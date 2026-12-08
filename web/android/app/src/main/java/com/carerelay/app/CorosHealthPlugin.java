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
import android.health.connect.datatypes.ActiveCaloriesBurnedRecord;
import android.health.connect.datatypes.ExerciseSessionRecord;
import android.health.connect.datatypes.HeartRateVariabilityRmssdRecord;
import android.health.connect.datatypes.InstantRecord;
import android.health.connect.datatypes.RestingHeartRateRecord;
import android.health.connect.datatypes.WeightRecord;
import android.health.connect.datatypes.AggregationType;
import android.health.connect.datatypes.DataOrigin;
import android.health.connect.datatypes.HeartRateRecord;
import android.health.connect.datatypes.Metadata;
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
import java.util.function.Function;

@CapacitorPlugin(name = "CorosHealth", permissions = {
    @Permission(alias = "steps", strings = {HealthReads.READ_STEPS}),
    @Permission(alias = "sleep", strings = {HealthReads.READ_SLEEP}),
    @Permission(alias = "heartRate", strings = {HealthReads.READ_HEART_RATE}),
    @Permission(alias = "activity", strings = {HealthReads.READ_EXERCISE, HealthReads.READ_ACTIVE_CALORIES_BURNED}),
    @Permission(alias = "vitals", strings = {HealthReads.READ_RESTING_HEART_RATE, HealthReads.READ_HEART_RATE_VARIABILITY, HealthReads.READ_WEIGHT})
})
public class CorosHealthPlugin extends Plugin {
    private static final String COROS = "com.yf.smart.coros.dist";
    private static final String SAKHI = "carerelay-344920654513.asia-south1.run.app";

    private boolean available() {
        return Build.VERSION.SDK_INT >= 34 && SdkExtensions.getExtensionVersion(34) >= 7
            && getContext().getSystemService(HealthConnectManager.class) != null;
    }

    static boolean trustedPage(String url) {
        if (url == null) return false;
        Uri page = Uri.parse(url);
        return "https".equals(page.getScheme()) && SAKHI.equals(page.getHost())
            && (page.getPort() == -1 || page.getPort() == 443)
            && page.getPath() != null && page.getPath().startsWith("/app/");
    }

    private void trustedCall(PluginCall call, Runnable work) {
        getActivity().runOnUiThread(() -> {
            if (!trustedPage(getBridge().getWebView().getUrl())) {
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
            requestPermissionForAliases(new String[]{"steps", "sleep", "heartRate", "activity", "vitals"}, call, "permissionResult");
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
        status.put("extendedAvailable", true);
        status.put("extendedAllowed", ready && (granted(HealthReads.READ_EXERCISE)
            || granted(HealthReads.READ_ACTIVE_CALORIES_BURNED) || granted(HealthReads.READ_RESTING_HEART_RATE)
            || granted(HealthReads.READ_HEART_RATE_VARIABILITY) || granted(HealthReads.READ_WEIGHT)));
        status.put("activityAllowed", ready && granted(HealthReads.READ_EXERCISE) && granted(HealthReads.READ_ACTIVE_CALORIES_BURNED));
        status.put("vitalsAllowed", ready && granted(HealthReads.READ_RESTING_HEART_RATE)
            && granted(HealthReads.READ_HEART_RATE_VARIABILITY) && granted(HealthReads.READ_WEIGHT));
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
            jobs.add(query(data, "steps", handler -> readSteps(manager, coros, weekStart, midnight, now,
                -1L, 0, 0, false, false, data, handler)));
        }
        if (granted(HealthReads.READ_HEART_RATE)) {
            jobs.add(aggregate(manager, coros, weekStart, now, HeartRateRecord.BPM_AVG,
                data, "heartWeekAverage", HealthReads.READ_HEART_RATE, Function.identity()));
        }
        if (granted(HealthReads.READ_EXERCISE)) {
            jobs.add(aggregate(manager, coros, midnight, now, ExerciseSessionRecord.EXERCISE_DURATION_TOTAL,
                data, "exerciseMinutes", HealthReads.READ_EXERCISE, millis -> millis / 60000));
        }
        if (granted(HealthReads.READ_ACTIVE_CALORIES_BURNED)) {
            jobs.add(aggregate(manager, coros, midnight, now, ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL,
                data, "activeCalories", HealthReads.READ_ACTIVE_CALORIES_BURNED,
                value -> Math.round(value.getInCalories() / 1000)));
        }
        if (granted(HealthReads.READ_RESTING_HEART_RATE)) {
            jobs.add(latest(manager, coros, weekStart, now, RestingHeartRateRecord.class, data, "restingHeart",
                HealthReads.READ_RESTING_HEART_RATE, RestingHeartRateRecord::getBeatsPerMinute));
        }
        if (granted(HealthReads.READ_HEART_RATE_VARIABILITY)) {
            jobs.add(latest(manager, coros, weekStart, now, HeartRateVariabilityRmssdRecord.class, data, "hrv",
                HealthReads.READ_HEART_RATE_VARIABILITY, HeartRateVariabilityRmssdRecord::getHeartRateVariabilityMillis));
        }
        if (granted(HealthReads.READ_WEIGHT)) {
            jobs.add(latest(manager, coros, now.minus(Duration.ofDays(29)), now, WeightRecord.class, data,
                "weight", HealthReads.READ_WEIGHT, value -> value.getWeight().getInGrams() / 1000));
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
                            .filter(record -> coros.equals(record.getMetadata().getDataOrigin()))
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
    private void readSteps(HealthConnectManager manager, DataOrigin origin, Instant weekStart, Instant midnight,
        Instant now, long token, long previousWeek, long previousToday, boolean hadWeek, boolean hadToday,
        JSObject data, QueryResult handler) {
        var builder = new ReadRecordsRequestUsingFilters.Builder<>(StepsRecord.class)
            .addDataOrigins(origin).setTimeRangeFilter(range(weekStart, now)).setPageSize(500);
        if (token != -1) builder.setPageToken(token);
        try {
            manager.readRecords(builder.build(), getContext().getMainExecutor(),
                new OutcomeReceiver<ReadRecordsResponse<StepsRecord>, HealthConnectException>() {
                    @Override public void onResult(ReadRecordsResponse<StepsRecord> response) {
                        if (!granted(HealthReads.READ_STEPS)) {
                            handler.success().run();
                            return;
                        }
                        long week = previousWeek;
                        long today = previousToday;
                        boolean foundWeek = hadWeek;
                        boolean foundToday = hadToday;
                        for (StepsRecord record : response.getRecords()) {
                            Metadata source = record.getMetadata();
                            if (!origin.equals(source.getDataOrigin())) continue;
                            long duration = Duration.between(record.getStartTime(), record.getEndTime()).toMillis();
                            if (duration <= 0) continue;
                            week += estimatedSteps(record, weekStart, now, duration);
                            foundWeek = true;
                            if (record.getEndTime().isAfter(midnight)) {
                                today += estimatedSteps(record, midnight, now, duration);
                                foundToday = true;
                            }
                        }
                        long next = response.getNextPageToken();
                        if (next != -1 && next != token) {
                            readSteps(manager, origin, weekStart, midnight, now, next, week, today, foundWeek, foundToday, data, handler);
                            return;
                        }
                        if (foundWeek) data.put("stepsWeek", week);
                        if (foundToday) data.put("stepsToday", today);
                        handler.success().run();
                    }
                    @Override public void onError(HealthConnectException error) { handler.failure().run(); }
                });
        } catch (RuntimeException error) {
            handler.failure().run();
        }
    }

    @RequiresApi(34)
    private static long estimatedSteps(StepsRecord record, Instant start, Instant end, long duration) {
        Instant from = record.getStartTime().isAfter(start) ? record.getStartTime() : start;
        Instant to = record.getEndTime().isBefore(end) ? record.getEndTime() : end;
        return to.isAfter(from) ? Math.round((double) record.getCount() * Duration.between(from, to).toMillis() / duration) : 0;
    }

    @RequiresApi(34)
    private <T> CompletableFuture<Void> aggregate(HealthConnectManager manager, DataOrigin origin, Instant start,
        Instant end, AggregationType<T> metric, JSObject data, String key, String permission, Function<T, ?> convert) {
        if (!start.isBefore(end)) return CompletableFuture.completedFuture(null);
        return query(data, key, handler -> {
            var request = new AggregateRecordsRequest.Builder<T>(range(start, end))
                .addAggregationType(metric).addDataOriginsFilter(origin).build();
            manager.aggregate(request, getContext().getMainExecutor(), outcome(handler,
                (AggregateRecordsResponse<T> response) -> {
                    T value = response.get(metric);
                    if (value != null && granted(permission)) data.put(key, convert.apply(value));
                }));
        });
    }

    @RequiresApi(34)
    private <T extends InstantRecord> CompletableFuture<Void> latest(HealthConnectManager manager, DataOrigin origin,
        Instant start, Instant end, Class<T> type, JSObject data, String key, String permission, Function<T, ?> convert) {
        return query(data, key, handler -> {
            var request = new ReadRecordsRequestUsingFilters.Builder<>(type)
                .addDataOrigins(origin).setTimeRangeFilter(range(start, end))
                .setAscending(false).setPageSize(1).build();
            manager.readRecords(request, getContext().getMainExecutor(), outcome(handler,
                (ReadRecordsResponse<T> response) -> {
                    if (!granted(permission)) return;
                    response.getRecords().stream().filter(record -> origin.equals(record.getMetadata().getDataOrigin()))
                        .findFirst().ifPresent(record -> data.put(key, convert.apply(record)));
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

    static final String READ_EXERCISE = "android.permission.health.READ_EXERCISE";

    static final String READ_ACTIVE_CALORIES_BURNED = "android.permission.health.READ_ACTIVE_CALORIES_BURNED";

    static final String READ_RESTING_HEART_RATE = "android.permission.health.READ_RESTING_HEART_RATE";

    static final String READ_HEART_RATE_VARIABILITY = "android.permission.health.READ_HEART_RATE_VARIABILITY";

    static final String READ_WEIGHT = "android.permission.health.READ_WEIGHT";

    private HealthReads() {}
}
