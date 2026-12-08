package com.carerelay.app;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public class OfflineModelWorker extends Worker {
    private static final long MAX_BYTES = 900_000_000L;

    public OfflineModelWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    static File modelRoot(Context context, String pack) {
        if (pack == null || !pack.matches("[a-z0-9-]{1,45}")) throw new IllegalArgumentException();
        return new File(context.getFilesDir(), "models/" + pack);
    }

    static File modelFile(File root, String name) {
        if (name == null || !name.matches("[a-zA-Z0-9_./-]{1,90}") ||
                name.startsWith("/") || name.contains("..")) throw new IllegalArgumentException();
        return new File(root, name);
    }

    @NonNull
    @Override
    public Result doWork() {
        try {
            var data = getInputData();
            File root = modelRoot(getApplicationContext(), data.getString("pack"));
            String[] names = data.getStringArray("names");
            String[] urls = data.getStringArray("urls");
            if (names == null || urls == null || names.length != urls.length) return Result.failure();
            for (int index = 0; index < names.length; index++) {
                File target = modelFile(root, names[index]);
                if (target.isFile() && target.length() > 0) continue;
                if (isStopped()) return Result.retry();
                download(urls[index], target);
            }
            return Result.success();
        } catch (IllegalArgumentException error) {
            return Result.failure();
        } catch (IOException error) {
            return getRunAttemptCount() < 5 ? Result.retry() : Result.failure();
        }
    }

    private HttpURLConnection connect(String address, long offset) throws IOException {
        URL url = new URL(address);
        for (int redirects = 0; redirects <= 6; redirects++) {
            String host = url.getHost().toLowerCase(java.util.Locale.ROOT);
            if (!"https".equals(url.getProtocol()) || (url.getPort() != -1 && url.getPort() != 443) ||
                    !(host.equals("huggingface.co") || host.endsWith(".huggingface.co") || host.endsWith(".hf.co"))) {
                throw new IllegalArgumentException();
            }
            HttpURLConnection connection = (HttpURLConnection) url.openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(30000);
            if (offset > 0) connection.setRequestProperty("Range", "bytes=" + offset + "-");
            if (connection.getResponseCode() / 100 != 3) return connection;
            String location = connection.getHeaderField("Location");
            connection.disconnect();
            if (location == null) throw new IOException("Model redirect missing");
            url = new URL(url, location);
        }
        throw new IOException("Too many model redirects");
    }

    private void download(String url, File target) throws IOException {
        File folder = target.getParentFile();
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("Model folder unavailable");
        File partial = new File(folder, target.getName() + ".partial");
        long offset = partial.length();
        HttpURLConnection connection = connect(url, offset);
        try {
            int status = connection.getResponseCode();
            if (status == 200) offset = 0;
            else if (status != 206 || offset == 0) throw new IOException("Model download unavailable");

            long expected = connection.getContentLengthLong();
            if (status == 206) {
                String range = connection.getHeaderField("Content-Range");
                if (range == null || !range.startsWith("bytes " + offset + "-") || !range.matches("bytes \\d+-\\d+/\\d+")) {
                    throw new IOException("Invalid model download range");
                }
                long total = Long.parseLong(range.substring(range.lastIndexOf('/') + 1));
                if (expected < 0 || offset + expected != total) throw new IOException("Incomplete model range");
            }
            if (offset + expected > MAX_BYTES || expected > folder.getUsableSpace()) {
                throw new IOException("Insufficient storage for model");
            }

            long received = offset;
            try (InputStream input = connection.getInputStream(); FileOutputStream output = new FileOutputStream(partial, offset > 0)) {
                byte[] buffer = new byte[65536];
                for (int count; (count = input.read(buffer)) != -1;) {
                    received += count;
                    if (isStopped() || received > MAX_BYTES) throw new IOException("Cancelled model download");
                    output.write(buffer, 0, count);
                }
                output.getFD().sync();
            }
            if (received == 0 || (expected >= 0 && received != offset + expected) || !partial.renameTo(target)) {
                throw new IOException("Incomplete model download");
            }
        } finally {
            connection.disconnect();
        }
    }
}
