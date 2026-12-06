package com.carerelay.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;

public class HealthPrivacyActivity extends Activity {
    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        new AlertDialog.Builder(this)
            .setTitle(R.string.health_privacy_title)
            .setMessage(R.string.health_privacy_description)
            .setPositiveButton(android.R.string.ok, (dialog, button) -> finish())
            .setOnDismissListener(dialog -> finish())
            .show();
    }
}
