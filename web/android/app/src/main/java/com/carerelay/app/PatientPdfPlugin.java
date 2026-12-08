package com.carerelay.app;

import android.app.Activity;
import android.content.Intent;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;

@CapacitorPlugin(name = "PatientPdf")
public class PatientPdfPlugin extends Plugin {
    @PluginMethod
    public void save(PluginCall call) {
        getActivity().runOnUiThread(() -> selectPdfDestination(call));
    }

    private void selectPdfDestination(PluginCall call) {
        if (!CorosHealthPlugin.trustedPage(getBridge().getWebView().getUrl())) {
            call.reject("Untrusted app page");
            return;
        }
        String base64 = call.getString("base64", "");
        if (!base64.startsWith("JVBER") || base64.length() > 12_000_000) {
            call.reject("Invalid PDF");
            return;
        }
        String filename = call.getString("filename", "sakhi-patient-brief.pdf");
        if (!filename.matches("[A-Za-z0-9_-]{1,80}\\.pdf")) {
            call.reject("Invalid PDF name");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/pdf")
            .putExtra(Intent.EXTRA_TITLE, filename);
        startActivityForResult(call, intent, "saveResult");
    }

    @ActivityCallback
    private void saveResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null || data.getData() == null) {
            call.resolve();
            return;
        }
        try (OutputStream stream = getContext().getContentResolver().openOutputStream(data.getData())) {
            if (stream == null) {
                call.reject("Unable to open PDF destination");
                return;
            }
            stream.write(Base64.decode(call.getString("base64", ""), Base64.DEFAULT));
        } catch (IOException | IllegalArgumentException | SecurityException error) {
            call.reject("Unable to save PDF");
            return;
        }
        call.resolve();
    }
}
