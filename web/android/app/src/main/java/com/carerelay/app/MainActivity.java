package com.carerelay.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SmsCodePlugin.class);
        registerPlugin(BodyMeshPlugin.class);
        registerPlugin(CorosHealthPlugin.class);
        super.onCreate(savedInstanceState);
        var settings = getBridge().getWebView().getSettings();
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
    }
}
