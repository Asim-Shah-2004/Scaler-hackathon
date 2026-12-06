package com.carerelay.app;

import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;

@CapacitorPlugin(name = "BodyMesh")
public class BodyMeshPlugin extends Plugin {

    @PluginMethod
    public void getModel(PluginCall call) {
        try (InputStream input = getContext().getAssets().open("body.glb")) {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int size;
            while ((size = input.read(chunk)) != -1) {
                bytes.write(chunk, 0, size);
            }
            JSObject result = new JSObject();
            result.put("data", Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP));
            call.resolve(result);
        } catch (IOException error) {
            call.reject("Bundled body model is unavailable", error);
        }
    }
}
