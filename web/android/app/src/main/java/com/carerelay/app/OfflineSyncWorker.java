package com.carerelay.app;

import android.content.Context;
import android.net.Uri;
import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Objects;
import org.json.JSONArray;
import org.json.JSONObject;

public class OfflineSyncWorker extends Worker {
    static final String WORK = "sakhi-offline-sync";

    public OfflineSyncWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    static void schedule(Context context, String owner, String token, String origin) throws Exception {
        URL endpoint = new URL(origin);
        boolean debugLoopback = BuildConfig.OFFLINE_SMOKE && "http".equals(endpoint.getProtocol())
                && "127.0.0.1".equals(endpoint.getHost());
        if ((!debugLoopback && !"https".equals(endpoint.getProtocol())) || endpoint.getUserInfo() != null || endpoint.getQuery() != null
                || !endpoint.getPath().isEmpty()) throw new IllegalArgumentException("Invalid API origin");
        JSONObject auth = new JSONObject().put("owner", owner).put("token", token).put("origin", origin);
        OfflineData.write(context, "offline.auth", auth.toString());
        var request = new OneTimeWorkRequest.Builder(OfflineSyncWorker.class)
                .setConstraints(new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()).build();
        WorkManager.getInstance(context).enqueueUniqueWork(WORK, ExistingWorkPolicy.APPEND_OR_REPLACE, request);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context context = getApplicationContext();
        try {
            while (!isStopped()) {
                String authText = OfflineData.read(context, "offline.auth");
                String vaultText = OfflineData.read(context, "offline.v1");
                if (authText == null || vaultText == null) return Result.success();
                JSONObject auth = new JSONObject(authText);
                JSONObject vault = new JSONObject(vaultText);
                if (!auth.getString("owner").equals(vault.optString("owner"))) return Result.success();
                JSONArray outbox = vault.getJSONArray("outbox");
                JSONObject edition = next(outbox);
                if (edition == null) return Result.success();
                Exchange response = apply(auth, edition);
                if (response.status == 401 || response.status == 403) return Result.success();
                if (response.status == 429 || response.status >= 500) return Result.retry();
                if (response.status / 100 != 2 && response.status != 409 && response.status != 422) return Result.failure();
                persist(context, authText, edition, response);
            }
            return Result.retry();
        } catch (IOException error) {
            return Result.retry();
        } catch (Exception error) {
            return Result.failure();
        }
    }

    private JSONObject next(JSONArray outbox) throws Exception {
        for (int i = 0; i < outbox.length(); i++) {
            JSONObject edit = outbox.getJSONObject(i);
            if (!edit.optBoolean("needsReview")) return edit;
        }
        return null;
    }

    private String target(JSONObject edit) throws Exception {
        String type = edit.getString("kind");
        if ("newReminder".equals(type)) return "reminder:" + edit.getJSONObject("reminder").getString("id");
        if ("rename".equals(type)) return "reminder:" + edit.getString("id");
        return type + ":" + edit.getString("day");
    }

    private record Exchange(int status, JSONObject record) {}

    private Exchange apply(JSONObject auth, JSONObject edit) throws Exception {
        String type = edit.getString("kind");
        String path;
        String method;
        JSONObject body = new JSONObject();
        switch (type) {
            case "newReminder":
                JSONObject reminder = edit.getJSONObject("reminder");
                path = "/v1/offline/reminders";
                method = "POST";
                body.put("operation", edit.getString("operation")).put("title", reminder.getString("title"))
                        .put("day", reminder.getString("on")).put("time", reminder.getJSONArray("times").getString(0));
                break;
            case "rename":
                path = "/v1/offline/reminders/" + Uri.encode(edit.getString("id"));
                method = "PATCH";
                body.put("before", edit.getString("before")).put("title", edit.getString("title"));
                break;
            case "cycle":
            case "period":
                path = ("cycle".equals(type) ? "/v1/offline/cycle/days/" : "/v1/offline/periods/")
                        + Uri.encode(edit.getString("day"));
                method = "PUT";
                body.put("before", edit.get("before")).put("after", edit.getJSONObject("after"));
                break;
            default:
                return new Exchange(422, null);
        }
        HttpURLConnection http = (HttpURLConnection) new URL(auth.getString("origin") + path).openConnection();
        try {
            http.setRequestMethod(method);
            http.setInstanceFollowRedirects(false);
            http.setConnectTimeout(12000);
            http.setReadTimeout(15000);
            http.setRequestProperty("Authorization", "Bearer " + auth.getString("token"));
            http.setRequestProperty("Content-Type", "application/json");
            http.setDoOutput(true);
            byte[] request = body.toString().getBytes(StandardCharsets.UTF_8);
            http.setFixedLengthStreamingMode(request.length);
            try (var output = http.getOutputStream()) {
                output.write(request);
            }
            int status = http.getResponseCode();
            if (status / 100 != 2) return new Exchange(status, null);
            try (InputStream input = http.getInputStream(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                for (int count; (count = input.read(buffer)) != -1;) {
                    if (output.size() > 131072) throw new IOException("Unexpected response size");
                    output.write(buffer, 0, count);
                }
                return new Exchange(status, new JSONObject(output.toString("UTF-8")));
            }
        } finally {
            http.disconnect();
        }
    }

    private void persist(Context context, String auth, JSONObject edit, Exchange response) throws Exception {
        while (!isStopped() && Objects.equals(auth, OfflineData.read(context, "offline.auth"))) {
            String previous = OfflineData.read(context, "offline.v1");
            if (previous == null) return;
            JSONObject vault = new JSONObject(previous);
            if (!new JSONObject(auth).getString("owner").equals(vault.optString("owner"))) return;
            JSONArray outbox = vault.getJSONArray("outbox");
            JSONArray updated = new JSONArray();
            boolean changed = false;
            for (int i = 0; i < outbox.length(); i++) {
                JSONObject item = outbox.getJSONObject(i);
                if (response.record != null && item.getString("operation").equals(edit.getString("operation"))) {
                    changed = true;
                    continue;
                }
                if (response.record == null && target(item).equals(target(edit))) {
                    item.put("needsReview", true);
                    changed = true;
                }
                updated.put(item);
            }
            if (!changed) return;
            if (response.record != null) updateCache(vault, edit.getString("kind"), response.record);
            vault.put("outbox", updated);
            if (OfflineData.compareAndWrite(context, previous, vault.toString())) return;
        }
    }

    private void updateCache(JSONObject vault, String kind, JSONObject saved) throws Exception {
        JSONObject owner = "cycle".equals(kind) ? vault : vault.optJSONObject("home");
        if (owner == null) return;
        String key = "cycle".equals(kind) ? "cycle" : "period".equals(kind) ? "periods" : "reminders";
        JSONArray records = owner.optJSONArray(key);
        JSONArray next = new JSONArray();
        if (!"stopped".equals(saved.optString("status"))) next.put(saved);
        if (records != null) {
            for (int i = 0; i < records.length(); i++) {
                JSONObject record = records.getJSONObject(i);
                if (!saved.getString("id").equals(record.optString("id"))) next.put(record);
            }
        }
        owner.put(key, next);
    }
}
