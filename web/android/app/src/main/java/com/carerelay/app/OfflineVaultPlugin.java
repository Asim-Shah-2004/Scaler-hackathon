package com.carerelay.app;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import androidx.work.Constraints;
import androidx.work.Data;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.WorkManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;

@CapacitorPlugin(name = "OfflineVault")
public class OfflineVaultPlugin extends Plugin {
    @PluginMethod
    public void connected(PluginCall call) {
        ConnectivityManager manager = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
        NetworkCapabilities network = manager.getNetworkCapabilities(manager.getActiveNetwork());
        JSObject result = new JSObject();
        result.put("online", network != null && network.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED));
        call.resolve(result);
    }

    @PluginMethod
    public void prepareModel(PluginCall call) {
        try {
            String pack = call.getString("pack");
            File root = OfflineModelWorker.modelRoot(getContext(), pack);
            JSArray names = call.getArray("names");
            JSArray urls = call.getArray("urls");
            if (names == null || urls == null || names.length() != urls.length() || names.length() > 16) {
                throw new IllegalArgumentException();
            }
            String[] modelNames = new String[names.length()];
            String[] sources = new String[names.length()];
            boolean ready = true;
            for (int index = 0; index < names.length(); index++) {
                modelNames[index] = names.getString(index);
                sources[index] = urls.getString(index);
                if (!OfflineModelWorker.modelFile(root, modelNames[index]).isFile()) ready = false;
            }
            if (!ready) {
                Data data = new Data.Builder().putString("pack", pack).putStringArray("names", modelNames)
                        .putStringArray("urls", sources).build();
                Constraints constraints = new Constraints.Builder().setRequiredNetworkType(NetworkType.UNMETERED)
                        .setRequiresStorageNotLow(true).build();
                var download = new OneTimeWorkRequest.Builder(OfflineModelWorker.class)
                        .setConstraints(constraints).setInputData(data).build();
                WorkManager.getInstance(getContext()).enqueueUniqueWork("sakhi-model-" + pack,
                        ExistingWorkPolicy.KEEP, download);
            }
            JSObject result = new JSObject();
            result.put("ready", ready);
            if (ready) result.put("path", root.getAbsolutePath());
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Could not prepare offline model");
        }
    }

    @PluginMethod
    public void read(PluginCall call) {
        try {
            JSObject result = new JSObject();
            result.put("value", OfflineData.read(getContext(), "offline.v1"));
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Could not read encrypted offline data");
        }
    }

    @PluginMethod
    public void write(PluginCall call) {
        try {
            String value = call.getString("value");
            if (value == null) throw new IllegalArgumentException();
            JSObject result = new JSObject();
            result.put("saved", OfflineData.compareAndWrite(getContext(), call.getString("expected"), value));
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Could not save encrypted offline data");
        }
    }

    @PluginMethod
    public void clear(PluginCall call) {
        OfflineData.clear(getContext(), "offline.v1");
        call.resolve();
    }

    @PluginMethod
    public void draft(PluginCall call) {
        OfflineQwen.start(getContext(), call, update -> notifyListeners("draftProgress", update));
    }

    @PluginMethod
    public void cancelDraft(PluginCall call) {
        OfflineQwen.cancel(call.getString("id"));
        call.resolve();
    }

    @PluginMethod
    public void sync(PluginCall call) {
        try {
            String token = call.getString("token");
            String owner = call.getString("owner");
            if (token == null || owner == null) {
                OfflineData.clear(getContext(), "offline.auth");
                WorkManager.getInstance(getContext()).cancelUniqueWork(OfflineSyncWorker.WORK);
            } else {
                OfflineSyncWorker.schedule(getContext(), owner, token, call.getString("origin"));
            }
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not schedule offline sync");
        }
    }
}
