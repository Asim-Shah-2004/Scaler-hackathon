package com.carerelay.app;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.health.connect.AggregateRecordsRequest;
import android.health.connect.AggregateRecordsResponse;
import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.ReadRecordsRequestUsingFilters;
import android.health.connect.ReadRecordsResponse;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.datatypes.AggregationType;
import android.health.connect.datatypes.DataOrigin;
import android.health.connect.datatypes.HeartRateRecord;
import android.health.connect.datatypes.SleepSessionRecord;
import android.health.connect.datatypes.StepsRecord;
import android.net.Uri;
import android.os.Build;
import android.os.OutcomeReceiver;
import android.os.ext.SdkExtensions;
import androidx.annotation.RequiresApi;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.concurrent.CompletableFuture;
import java.util.function.Consumer;

@CapacitorPlugin(name = "CorosHealth", permissions = {
    @Permission(alias = "steps", strings = {HealthReads.READ_STEPS}),
    @Permission(alias = "sleep", strings = {HealthReads.READ_SLEEP}),
    @Permission(alias = "heartRate", strings = {HealthReads.READ_HEART_RATE})
})
public class CorosHealthPlugin extends Plugin {
    private static final String COROS = "com.yf.smart.coros.dist";
    private static final String SAKHI = "carerelay-344920654513.asia-south1.run.app";

    private boolean available() {
        return Build.VERSION.SDK_INT >= 34 && SdkExtensions.getExtensionVersion(34) >= 7
            && getContext().getSystemService(HealthConnectManager.class) != null;
    }

    private boolean trustedPage() {
        String url = getBridge().getWebView().getUrl();
        if (url == null) return false;
        Uri page = Uri.parse(url);
        return "https".equals(page.getScheme()) && SAKHI.equals(page.getHost())
            && (page.getPort() == -1 || page.getPort() == 443)
            && page.getPath() != null && page.getPath().startsWith("/app/");
    }

    private void trustedCall(PluginCall call, Runnable work) {
        getActivity().runOnUiThread(() -> {
            if (!trustedPage()) {
                call.reject("Health data is available only in Sakhi.");
                return;
            }
            work.run();
        });
    }

    private boolean granted(String permission) {
        return getContext().checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void status(PluginCall call) {
        trustedCall(call, () -> call.resolve(connectionStatus()));
    }

    @PluginMethod
    public void connect(PluginCall call) {
        trustedCall(call, () -> {
            if (!available()) {
                call.resolve(connectionStatus());
                return;
            }
            requestPermissionForAliases(new String[]{"steps", "sleep", "heartRate"}, call, "permissionResult");
        });
    }

    @PermissionCallback
    private void permissionResult(PluginCall call) {
        trustedCall(call, () -> call.resolve(connectionStatus()));
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        trustedCall(call, () -> {
            if (!available()) {
                call.unavailable();
                return;
            }
            try {
                getActivity().startActivity(new Intent(HealthConnectManager.ACTION_MANAGE_HEALTH_PERMISSIONS)
                    .putExtra(Intent.EXTRA_PACKAGE_NAME, getContext().getPackageName()));
                call.resolve();
            } catch (android.content.ActivityNotFoundException error) {
                call.unavailable();
            }
        });
    }

    private JSObject connectionStatus() {
        JSObject status = new JSObject();
        boolean ready = available();
        status.put("available", ready);
        status.put("stepsAllowed", ready && granted(HealthReads.READ_STEPS));
        status.put("sleepAllowed", ready && granted(HealthReads.READ_SLEEP));
        status.put("heartAllowed", ready && granted(HealthReads.READ_HEART_RATE));
        return status;
    }

    @PluginMethod
    public void read(PluginCall call) {
        trustedCall(call, () -> {
            if (!available()) {
                call.resolve(connectionStatus());
                return;
            }
            readCoros(call);
        });
    }

    @RequiresApi(34)
    private void readCoros(PluginCall call) {
        JSObject data = connectionStatus();
        HealthConnectManager manager = getContext().getSystemService(HealthConnectManager.class);
        DataOrigin coros = new DataOrigin.Builder().setPackageName(COROS).build();
        Instant now = Instant.now();
        ZoneId zone = ZoneId.systemDefault();
        Instant midnight = LocalDate.now(zone).atStartOfDay(zone).toInstant();
        Instant weekStart = now.minus(Duration.ofDays(7));
        var jobs = new java.util.ArrayList<CompletableFuture<Void>>();

        if (granted(HealthReads.READ_STEPS)) {
            jobs.add(aggregate(manager, coros, midnight, now, StepsRecord.STEPS_COUNT_TOTAL,
                data, "stepsToday", HealthReads.READ_STEPS));
            jobs.add(aggregate(manager, coros, weekStart, now, StepsRecord.STEPS_COUNT_TOTAL,
                data, "stepsWeek", HealthReads.READ_STEPS));
        }
        if (granted(HealthReads.READ_HEART_RATE)) {
            jobs.add(aggregate(manager, coros, weekStart, now, HeartRateRecord.BPM_AVG,
                data, "heartWeekAverage", HealthReads.READ_HEART_RATE));
        }
        if (granted(HealthReads.READ_SLEEP)) {
            jobs.add(query(data, "sleep", handler -> {
                var request = new ReadRecordsRequestUsingFilters.Builder<>(SleepSessionRecord.class)
                    .addDataOrigins(coros).setTimeRangeFilter(range(weekStart, now))
                    .setAscending(false).setPageSize(100).build();
                manager.readRecords(request, getContext().getMainExecutor(),
                    outcome(handler, (ReadRecordsResponse<SleepSessionRecord> response) -> {
                        if (!granted(HealthReads.READ_SLEEP)) return;
                        response.getRecords().stream().filter(record -> !record.getEndTime().isAfter(now))
                            .max(Comparator.comparing(SleepSessionRecord::getEndTime))
                            .ifPresent(record -> {
                                data.put("sleepMinutes", Duration.between(record.getStartTime(), record.getEndTime()).toMinutes());
                                data.put("sleepEndedAt", record.getEndTime().toString());
                            });
                    }));
            }));
        }
        CompletableFuture.allOf(jobs.toArray(new CompletableFuture<?>[0])).thenRun(
            () -> trustedCall(call, () -> call.resolve(data)));
    }

    @RequiresApi(34)
    private CompletableFuture<Void> aggregate(HealthConnectManager manager, DataOrigin origin, Instant start,
        Instant end, AggregationType<Long> metric, JSObject data, String key, String permission) {
        if (!start.isBefore(end)) return CompletableFuture.completedFuture(null);
        return query(data, key, handler -> {
            var request = new AggregateRecordsRequest.Builder<Long>(range(start, end))
                .addAggregationType(metric).addDataOriginsFilter(origin).build();
            manager.aggregate(request, getContext().getMainExecutor(), outcome(handler,
                (AggregateRecordsResponse<Long> response) -> {
                    Long value = response.get(metric);
                    if (value != null && granted(permission)
                        && response.getDataOrigins(metric).contains(origin)) data.put(key, value);
                }));
        });
    }

    @RequiresApi(34)
    private static TimeInstantRangeFilter range(Instant start, Instant end) {
        return new TimeInstantRangeFilter.Builder().setStartTime(start).setEndTime(end).build();
    }

    private static CompletableFuture<Void> query(JSObject data, String key, Consumer<QueryResult> submit) {
        var completed = new CompletableFuture<Void>();
        Runnable fail = () -> {
            data.put(key + "Error", true);
            completed.complete(null);
        };
        QueryResult handler = new QueryResult(fail, () -> completed.complete(null));
        try {
            submit.accept(handler);
        } catch (RuntimeException error) {
            fail.run();
        }
        return completed;
    }

    private record QueryResult(Runnable failure, Runnable success) {}

    @RequiresApi(34)
    private static <T> OutcomeReceiver<T, HealthConnectException> outcome(QueryResult result, Consumer<T> consume) {
        return new OutcomeReceiver<>() {
            @Override public void onResult(T value) {
                try {
                    consume.accept(value);
                    result.success().run();
                } catch (RuntimeException error) {
                    result.failure().run();
                }
            }
            @Override public void onError(HealthConnectException error) { result.failure().run(); }
        };
    }
}

final class HealthReads {
    static final String READ_STEPS = "android.permission.health.READ_STEPS";
    static final String READ_SLEEP = "android.permission.health.READ_SLEEP";
    static final String READ_HEART_RATE = "android.permission.health.READ_HEART_RATE";

    private HealthReads() {}
}
