package com.carerelay.app;

import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import java.io.File;
import java.nio.ByteBuffer;
import java.nio.CharBuffer;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.function.Consumer;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

final class OfflineQwen {
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();
    private static String activeId;

    private OfflineQwen() {}

    private interface DraftProgress {
        void accept(byte[] text);
    }

    private static native void reset();
    private static native void interrupt();
    private static native byte[] draft(byte[] path, byte[] prompt, DraftProgress progress);

    static synchronized void start(Context context, PluginCall call, Consumer<JSObject> progress) {
        String id = call.getString("id", "");
        String request = call.getString("request", "").trim();
        String language = call.getString("language", "en-IN");
        if (activeId != null || id.isEmpty() || request.isEmpty() || request.length() > 900 ||
                !language.matches("[a-z]{2}(?:-[A-Z]{2})?")) {
            call.resolve();
            return;
        }
        File root = OfflineModelWorker.modelRoot(context, "qwen35-08b-gguf-v1");
        File model = OfflineModelWorker.modelFile(root, "qwen.gguf");
        if (!model.isFile()) {
            call.resolve();
            return;
        }
        try {
            System.loadLibrary("sakhiqwen");
            reset();
        } catch (LinkageError error) {
            call.reject("On-device drafting is unavailable");
            return;
        }
        activeId = id;
        EXECUTOR.execute(() -> generate(model, language, request, call, id, progress));
    }

    private static void generate(File model, String language, String request, PluginCall call,
                                 String id, Consumer<JSObject> progress) {
        try {
            String instruction = "Write short drafts or neutral summaries for Sakhi in " + language +
                    ". Output only the draft. Use only supplied facts. Do not diagnose, recommend treatment or doses, " +
                    "or claim that a message was sent or an app action was done.";
            String prompt = "<|im_start|>system\n" + instruction + "<|im_end|>\n<|im_start|>user\n" +
                    request.replace("<|", "< |") + "<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n";
            byte[] output = draft(model.getAbsolutePath().getBytes(StandardCharsets.UTF_8),
                    prompt.getBytes(StandardCharsets.UTF_8), partial -> {
                        CharBuffer text = CharBuffer.allocate(partial.length);
                        StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPLACE)
                                .decode(ByteBuffer.wrap(partial), text, false);
                        text.flip();
                        JSObject update = new JSObject();
                        update.put("id", id);
                        update.put("text", text.toString().trim());
                        progress.accept(update);
                    });
            JSObject result = new JSObject();
            if (output != null) result.put("text", new String(output, StandardCharsets.UTF_8).trim());
            call.resolve(result);
        } catch (Exception | LinkageError error) {
            call.reject("On-device drafting is unavailable");
        } finally {
            synchronized (OfflineQwen.class) {
                activeId = null;
            }
        }
    }

    static synchronized void cancel(String id) {
        if (id != null && id.equals(activeId)) interrupt();
    }
}
