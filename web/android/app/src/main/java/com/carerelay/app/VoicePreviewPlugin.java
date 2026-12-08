package com.carerelay.app;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "VoicePreview")
public class VoicePreviewPlugin extends Plugin {
    @PluginMethod
    public void setActive(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            boolean available = getActivity() instanceof MainActivity activity
                    && activity.setVoicePreviewActive(Boolean.TRUE.equals(call.getBoolean("active")));
            JSObject result = new JSObject();
            result.put("available", available);
            call.resolve(result);
        });
    }

    @PluginMethod
    public void enterPreview(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            boolean available = getActivity() instanceof MainActivity activity && activity.enterVoicePreview();
            JSObject result = new JSObject();
            result.put("available", available);
            call.resolve(result);
        });
    }

    @PluginMethod
    public void openWhatsApp(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            boolean available = false;
            for (String app : new String[]{"com.whatsapp", "com.whatsapp.w4b"}) {
                Intent launch = getActivity().getPackageManager().getLaunchIntentForPackage(app);
                if (launch == null) continue;
                try {
                    getActivity().startActivity(launch);
                    available = true;
                    break;
                } catch (ActivityNotFoundException ignored) {
                    // The app can be uninstalled between package discovery and launch.
                }
            }
            JSObject result = new JSObject();
            result.put("available", available);
            call.resolve(result);
        });
    }
}
