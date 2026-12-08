package com.carerelay.app;

import android.app.PictureInPictureParams;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private boolean voiceActive;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SmsCodePlugin.class);
        registerPlugin(PhoneSignInPlugin.class);
        registerPlugin(OfflineVaultPlugin.class);
        registerPlugin(BodyMeshPlugin.class);
        registerPlugin(CorosHealthPlugin.class);
        registerPlugin(PatientPdfPlugin.class);
        registerPlugin(VoicePreviewPlugin.class);
        super.onCreate(savedInstanceState);
        var settings = getBridge().getWebView().getSettings();
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
    }

    boolean setVoicePreviewActive(boolean active) {
        if (Build.VERSION.SDK_INT < 26 || !getPackageManager().hasSystemFeature(
                PackageManager.FEATURE_PICTURE_IN_PICTURE)) return false;
        voiceActive = active;
        PictureInPictureParams.Builder builder = new PictureInPictureParams.Builder()
                .setAspectRatio(new Rational(1, 1));
        if (Build.VERSION.SDK_INT >= 31) builder.setAutoEnterEnabled(active);
        setPictureInPictureParams(builder.build());
        return true;
    }

    boolean enterVoicePreview() {
        if (!setVoicePreviewActive(true) || Build.VERSION.SDK_INT < 26) return false;
        if (isInPictureInPictureMode()) return true;
        try {
            return enterPictureInPictureMode(new PictureInPictureParams.Builder()
                    .setAspectRatio(new Rational(1, 1)).build());
        } catch (IllegalStateException | SecurityException denied) {
            return false;
        }
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (voiceActive && Build.VERSION.SDK_INT >= 26 && Build.VERSION.SDK_INT < 31) {
            enterPictureInPictureMode(new PictureInPictureParams.Builder()
                    .setAspectRatio(new Rational(1, 1)).build());
        }
    }

    @Override
    public void onPictureInPictureModeChanged(boolean floating, Configuration configuration) {
        super.onPictureInPictureModeChanged(floating, configuration);
        notifyVoiceWindow(floating ? "floating" : "full");
    }

    @Override
    public void onStop() {
        super.onStop();
        if (voiceActive && (Build.VERSION.SDK_INT < 26 || !isInPictureInPictureMode())) {
            setVoicePreviewActive(false);
            notifyVoiceWindow("hidden");
        }
    }

    private void notifyVoiceWindow(String mode) {
        if (getBridge() == null) return;
        getBridge().getWebView().evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('sakhi-voice-window',{detail:'" + mode + "'}))",
                null);
    }
}
