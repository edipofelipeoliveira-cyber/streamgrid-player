import fs from 'node:fs';
import path from 'node:path';

/**
 * Configures the generated Capacitor Android project for 100% 10-foot Android TV / Google TV:
 * 1. Installs official VISTUNO app icon and 16:9 Android TV Leanback banner.
 * 2. Allows cleartext HTTP & custom network security config for user IPTV playlists/streams.
 * 3. Adds AndroidX Media3 ExoPlayer (Open Source, Apache 2.0) to android/app/build.gradle
 *    for zero-copy hardware 4K SurfaceView playback (HLS, MPEG-TS, DASH, RTSP, MP4, MKV, HEVC).
 * 4. Generates NativePlayerActivity.java (fullscreen hardware ExoPlayer with D-Pad controls,
 *    configurable buffer, resume position return, and clean auto-hiding title overlay).
 * 5. Patches MainActivity.java with @JavascriptInterface ("VistunoNative") for Native ExoPlayer
 *    & native Android External Player chooser (VLC / MX Player / Nova), plus hardware-accelerated
 *    WebView tuning and D-Pad / Back / TV remote key routing.
 */

const resDir = 'android/app/src/main/res';
const manifestPath = 'android/app/src/main/AndroidManifest.xml';
const gradlePath = 'android/app/build.gradle';
const javaPkgDir = 'android/app/src/main/java/com/vistuno/play';
const xmlDir = path.join(resDir, 'xml');
const drawableDir = path.join(resDir, 'drawable');

fs.mkdirSync(xmlDir, { recursive: true });
fs.mkdirSync(drawableDir, { recursive: true });
fs.mkdirSync(javaPkgDir, { recursive: true });

// 1. Copy official VISTUNO TV Banner & App Icons into Android resources
const appIconSrc = 'public/vistuno-app-icon.png';
const tvBannerSrc = 'public/vistuno-tv-banner.png';

if (fs.existsSync(tvBannerSrc)) {
  fs.copyFileSync(tvBannerSrc, path.join(drawableDir, 'tv_banner.png'));
  console.log('Installed Android TV Leanback banner -> res/drawable/tv_banner.png');
}

if (fs.existsSync(appIconSrc)) {
  const mipmapDirs = [
    'mipmap-mdpi',
    'mipmap-hdpi',
    'mipmap-xhdpi',
    'mipmap-xxhdpi',
    'mipmap-xxxhdpi',
  ];
  for (const d of mipmapDirs) {
    const fullDir = path.join(resDir, d);
    fs.mkdirSync(fullDir, { recursive: true });
    fs.copyFileSync(appIconSrc, path.join(fullDir, 'ic_launcher.png'));
    fs.copyFileSync(appIconSrc, path.join(fullDir, 'ic_launcher_round.png'));
    fs.copyFileSync(appIconSrc, path.join(fullDir, 'ic_launcher_foreground.png'));
  }

  const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');
  if (fs.existsSync(anydpiDir)) {
    fs.rmSync(anydpiDir, { recursive: true, force: true });
  }
  console.log('Installed official VISTUNO launcher icons across all mipmap densities.');
}

// 2. Network security config (allows user-provided HTTP IPTV streams/servers)
fs.writeFileSync(
  path.join(xmlDir, 'network_security_config.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="true">
        <trust-anchors>
            <certificates src="system" />
        </trust-anchors>
    </base-config>
</network-security-config>
`,
  'utf8'
);

// 3. Inject AndroidX Media3 ExoPlayer dependencies into android/app/build.gradle
if (fs.existsSync(gradlePath)) {
  let gradle = fs.readFileSync(gradlePath, 'utf8');
  if (!gradle.includes('androidx.media3:media3-exoplayer')) {
    const media3Deps = `
    // VISTUNO Native 4K Hardware Player (AndroidX Media3 ExoPlayer — Apache 2.0)
    implementation "androidx.media3:media3-exoplayer:1.5.1"
    implementation "androidx.media3:media3-exoplayer-hls:1.5.1"
    implementation "androidx.media3:media3-exoplayer-dash:1.5.1"
    implementation "androidx.media3:media3-exoplayer-rtsp:1.5.1"
    implementation "androidx.media3:media3-datasource:1.5.1"
    implementation "androidx.media3:media3-ui:1.5.1"
`;
    gradle = gradle.replace(/dependencies\s*\{/, `dependencies {${media3Deps}`);
    fs.writeFileSync(gradlePath, gradle, 'utf8');
    console.log('Added AndroidX Media3 ExoPlayer 1.5.1 dependencies to android/app/build.gradle.');
  }
}

// 4. Patch AndroidManifest.xml (Leanback TV, cleartext HTTP, hardware acceleration, NativePlayerActivity)
let xml = fs.readFileSync(manifestPath, 'utf8');
const bannerAttr = fs.existsSync(tvBannerSrc)
  ? 'android:banner="@drawable/tv_banner"'
  : 'android:banner="@mipmap/ic_launcher"';

if (!xml.includes('android:usesCleartextTraffic')) {
  xml = xml.replace(
    '<application',
    `<application android:usesCleartextTraffic="true" android:hardwareAccelerated="true" android:largeHeap="true" ${bannerAttr}`
  );
}

if (!xml.includes('android:networkSecurityConfig')) {
  xml = xml.replace(
    '<application',
    '<application android:networkSecurityConfig="@xml/network_security_config"'
  );
}

if (!xml.includes('android.software.leanback')) {
  xml = xml.replace(
    '<application',
    '<uses-feature android:name="android.software.leanback" android:required="false" />\n    <uses-feature android:name="android.hardware.touchscreen" android:required="false" />\n    <application'
  );
}

if (!xml.includes('LEANBACK_LAUNCHER')) {
  xml = xml.replace(
    '<category android:name="android.intent.category.LAUNCHER" />',
    '<category android:name="android.intent.category.LAUNCHER" />\n                <category android:name="android.intent.category.LEANBACK_LAUNCHER" />'
  );
}

if (!xml.includes('NativePlayerActivity')) {
  const nativeActivityXml = `
        <activity
            android:name=".NativePlayerActivity"
            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|smallestScreenSize|locale|layoutDirection|fontScale|screenLayout|density|uiMode"
            android:exported="false"
            android:launchMode="singleTop"
            android:screenOrientation="sensorLandscape"
            android:theme="@style/Theme.AppCompat.NoActionBar" />
    </application>`;
  xml = xml.replace('</application>', nativeActivityXml);
}

fs.writeFileSync(manifestPath, xml, 'utf8');
console.log('AndroidManifest.xml & network_security_config.xml patched successfully.');

// 5. Generate NativePlayerActivity.java (True Hardware Media3 ExoPlayer on SurfaceView for Android TV)
const nativePlayerJava = `package com.vistuno.play;

import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.annotation.OptIn;
import androidx.appcompat.app.AppCompatActivity;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.DefaultDataSource;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.DefaultLoadControl;
import androidx.media3.exoplayer.DefaultRenderersFactory;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.ui.PlayerView;

@OptIn(markerClass = UnstableApi.class)
public class NativePlayerActivity extends AppCompatActivity {
    public static final String EXTRA_URL = "url";
    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_SUBTITLE = "subtitle";
    public static final String EXTRA_IS_LIVE = "isLive";
    public static final String EXTRA_START_MS = "startMs";
    public static final String EXTRA_BUFFER_SEC = "bufferSec";

    public static final String RESULT_POSITION_SEC = "positionSec";
    public static final String RESULT_DURATION_SEC = "durationSec";
    public static final String RESULT_ERROR = "error";

    private ExoPlayer player;
    private PlayerView playerView;
    private ProgressBar loadingSpinner;
    private LinearLayout titleOverlay;
    private boolean isLive = false;
    private String lastErrorMsg = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideSystemUi();

        String streamUrl = getIntent().getStringExtra(EXTRA_URL);
        String title = getIntent().getStringExtra(EXTRA_TITLE);
        String subtitle = getIntent().getStringExtra(EXTRA_SUBTITLE);
        isLive = getIntent().getBooleanExtra(EXTRA_IS_LIVE, false);
        long startMs = getIntent().getLongExtra(EXTRA_START_MS, 0L);
        int bufferSec = getIntent().getIntExtra(EXTRA_BUFFER_SEC, 30);

        if (streamUrl == null || streamUrl.trim().isEmpty()) {
            finishWithResult("URL de vídeo inválida.");
            return;
        }

        // Root black cinema container
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        root.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        // Hardware SurfaceView Media3 PlayerView
        playerView = new PlayerView(this);
        playerView.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        playerView.setBackgroundColor(Color.BLACK);
        playerView.setUseController(true);
        playerView.setControllerShowTimeoutMs(4000);
        playerView.setControllerHideOnTouch(true);
        playerView.setKeepScreenOn(true);
        playerView.setFocusable(true);
        root.addView(playerView);

        // Minimalist top title bar synced with PlayerView controller visibility
        titleOverlay = new LinearLayout(this);
        titleOverlay.setOrientation(LinearLayout.VERTICAL);
        int padH = dp(28);
        int padV = dp(20);
        titleOverlay.setPadding(padH, padV, padH, dp(32));
        GradientDrawable topFade = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{Color.argb(215, 8, 9, 12), Color.argb(0, 8, 9, 12)}
        );
        titleOverlay.setBackground(topFade);
        FrameLayout.LayoutParams titleParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.TOP
        );
        titleOverlay.setLayoutParams(titleParams);

        LinearLayout titleRow = new LinearLayout(this);
        titleRow.setOrientation(LinearLayout.HORIZONTAL);
        titleRow.setGravity(Gravity.CENTER_VERTICAL);

        if (isLive) {
            TextView liveBadge = new TextView(this);
            liveBadge.setText("AO VIVO");
            liveBadge.setTextColor(Color.WHITE);
            liveBadge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            liveBadge.setTypeface(Typeface.DEFAULT_BOLD);
            liveBadge.setPadding(dp(8), dp(3), dp(8), dp(3));
            GradientDrawable badgeBg = new GradientDrawable();
            badgeBg.setColor(Color.parseColor("#F43F5E"));
            badgeBg.setCornerRadius(dp(99));
            liveBadge.setBackground(badgeBg);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
            );
            lp.rightMargin = dp(10);
            titleRow.addView(liveBadge, lp);
        }

        TextView titleView = new TextView(this);
        titleView.setText(title != null && !title.isEmpty() ? title : "VISTUNO");
        titleView.setTextColor(Color.parseColor("#F5F6F8"));
        titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        titleView.setTypeface(Typeface.DEFAULT_BOLD);
        titleView.setSingleLine(true);
        titleRow.addView(titleView);
        titleOverlay.addView(titleRow);

        if (subtitle != null && !subtitle.trim().isEmpty()) {
            TextView subView = new TextView(this);
            subView.setText(subtitle);
            subView.setTextColor(Color.parseColor("#A5AEBC"));
            subView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
            subView.setSingleLine(true);
            LinearLayout.LayoutParams subLp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
            );
            subLp.topMargin = dp(3);
            titleOverlay.addView(subView, subLp);
        }

        root.addView(titleOverlay);

        // Center buffering spinner
        loadingSpinner = new ProgressBar(this);
        FrameLayout.LayoutParams spinParams = new FrameLayout.LayoutParams(
                dp(46),
                dp(46),
                Gravity.CENTER
        );
        root.addView(loadingSpinner, spinParams);

        setContentView(root);

        playerView.setControllerVisibilityListener(
                (PlayerView.ControllerVisibilityListener) visibility -> titleOverlay.setVisibility(visibility)
        );

        initializeExoPlayer(streamUrl, startMs, bufferSec);
    }

    private void initializeExoPlayer(String streamUrl, long startMs, int bufferSec) {
        int clampedSec = Math.max(6, Math.min(120, bufferSec));
        int minBufferMs = Math.max(15000, clampedSec * 1000);
        int maxBufferMs = Math.max(minBufferMs + 15000, clampedSec * 2000);
        int playbackStartMs = clampedSec <= 10 ? 1200 : 2000;
        int rebufferMs = clampedSec <= 10 ? 2500 : 4000;

        DefaultLoadControl loadControl = new DefaultLoadControl.Builder()
                .setBufferDurationsMs(minBufferMs, maxBufferMs, playbackStartMs, rebufferMs)
                .setPrioritizeTimeOverSizeThresholds(true)
                .build();

        DefaultHttpDataSource.Factory httpFactory = new DefaultHttpDataSource.Factory()
                .setUserAgent("VISTUNO-TV/1.0 (Android TV; ExoPlayer)")
                .setAllowCrossProtocolRedirects(true)
                .setConnectTimeoutMs(12000)
                .setReadTimeoutMs(20000);

        DefaultDataSource.Factory dataSourceFactory = new DefaultDataSource.Factory(this, httpFactory);
        DefaultMediaSourceFactory mediaSourceFactory = new DefaultMediaSourceFactory(dataSourceFactory);

        DefaultRenderersFactory renderersFactory = new DefaultRenderersFactory(this)
                .setExtensionRendererMode(DefaultRenderersFactory.EXTENSION_RENDERER_MODE_PREFER)
                .setEnableDecoderFallback(true);

        AudioAttributes audioAttributes = new AudioAttributes.Builder()
                .setContentType(C.AUDIO_CONTENT_TYPE_MOVIE)
                .setUsage(C.USAGE_MEDIA)
                .build();

        player = new ExoPlayer.Builder(this, renderersFactory)
                .setMediaSourceFactory(mediaSourceFactory)
                .setLoadControl(loadControl)
                .setAudioAttributes(audioAttributes, true)
                .setHandleAudioBecomingNoisy(true)
                .build();

        player.addListener(new Player.Listener() {
            @Override
            public void onPlaybackStateChanged(int playbackState) {
                if (loadingSpinner != null) {
                    loadingSpinner.setVisibility(
                            playbackState == Player.STATE_BUFFERING ? View.VISIBLE : View.GONE
                    );
                }
            }

            @Override
            public void onPlayerError(@NonNull PlaybackException error) {
                if (loadingSpinner != null) {
                    loadingSpinner.setVisibility(View.GONE);
                }
                lastErrorMsg = "Erro no player nativo (" + error.getErrorCodeName() + "). Tente outra versão ou player externo.";
                Toast.makeText(NativePlayerActivity.this, lastErrorMsg, Toast.LENGTH_LONG).show();
            }
        });

        playerView.setPlayer(player);

        MediaItem mediaItem = MediaItem.fromUri(Uri.parse(streamUrl));
        player.setMediaItem(mediaItem);
        if (!isLive && startMs > 3000) {
            player.seekTo(startMs);
        }
        player.prepare();
        player.setPlayWhenReady(true);
        playerView.requestFocus();
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int keyCode = event.getKeyCode();
        int action = event.getAction();

        if (action == KeyEvent.ACTION_DOWN) {
            if (keyCode == KeyEvent.KEYCODE_BACK) {
                finishWithResult(lastErrorMsg);
                return true;
            }

            if (player != null && playerView != null && !playerView.isControllerFullyVisible()) {
                if (keyCode == KeyEvent.KEYCODE_DPAD_CENTER
                        || keyCode == KeyEvent.KEYCODE_ENTER
                        || keyCode == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE) {
                    if (player.isPlaying()) {
                        player.pause();
                    } else {
                        player.play();
                    }
                    playerView.showController();
                    return true;
                }
                if (!isLive && keyCode == KeyEvent.KEYCODE_DPAD_RIGHT) {
                    long dur = player.getDuration();
                    long next = player.getCurrentPosition() + 10000L;
                    if (dur > 0) next = Math.min(dur, next);
                    player.seekTo(next);
                    playerView.showController();
                    return true;
                }
                if (!isLive && keyCode == KeyEvent.KEYCODE_DPAD_LEFT) {
                    long prev = Math.max(0L, player.getCurrentPosition() - 10000L);
                    player.seekTo(prev);
                    playerView.showController();
                    return true;
                }
                if (keyCode == KeyEvent.KEYCODE_DPAD_UP || keyCode == KeyEvent.KEYCODE_DPAD_DOWN) {
                    playerView.showController();
                    return true;
                }
            }
        }
        return super.dispatchKeyEvent(event);
    }

    private void finishWithResult(String errorMsg) {
        Intent data = new Intent();
        if (player != null) {
            long posMs = Math.max(0L, player.getCurrentPosition());
            long durMs = Math.max(0L, player.getDuration());
            data.putExtra(RESULT_POSITION_SEC, (double) posMs / 1000.0);
            data.putExtra(RESULT_DURATION_SEC, (double) durMs / 1000.0);
        }
        if (errorMsg != null) {
            data.putExtra(RESULT_ERROR, errorMsg);
        }
        setResult(RESULT_OK, data);
        finish();
    }

    private void hideSystemUi() {
        View decor = getWindow().getDecorView();
        decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
        );
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                value,
                getResources().getDisplayMetrics()
        ));
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (player != null) {
            player.pause();
        }
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (player != null) {
            player.release();
            player = null;
        }
    }
}
`;

fs.writeFileSync(path.join(javaPkgDir, 'NativePlayerActivity.java'), nativePlayerJava, 'utf8');
console.log('Generated NativePlayerActivity.java (AndroidX Media3 Hardware ExoPlayer).');

// 6. Patch MainActivity.java for Native ExoPlayer JS Bridge, External Intent, WebView GPU tuning & D-Pad routing
const mainActivityPath = path.join(javaPkgDir, 'MainActivity.java');
if (fs.existsSync(mainActivityPath)) {
  const tvMainActivity = `package com.vistuno.play;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int REQ_NATIVE_PLAYER = 9042;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView wv = getBridge() != null ? getBridge().getWebView() : null;
        if (wv != null) {
            wv.setFocusable(true);
            wv.setFocusableInTouchMode(true);
            wv.requestFocus();
            wv.setLayerType(View.LAYER_TYPE_HARDWARE, null);
            wv.setOverScrollMode(View.OVER_SCROLL_NEVER);

            WebSettings settings = wv.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setUseWideViewPort(true);
            settings.setLoadWithOverviewMode(true);

            wv.addJavascriptInterface(new VistunoNativeBridge(), "VistunoNative");
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        WebView wv = getBridge() != null ? getBridge().getWebView() : null;
        if (wv != null) {
            wv.requestFocus();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_NATIVE_PLAYER) {
            double posSec = 0;
            double durSec = 0;
            String err = "";
            if (data != null) {
                posSec = data.getDoubleExtra(NativePlayerActivity.RESULT_POSITION_SEC, 0);
                durSec = data.getDoubleExtra(NativePlayerActivity.RESULT_DURATION_SEC, 0);
                String rawErr = data.getStringExtra(NativePlayerActivity.RESULT_ERROR);
                if (rawErr != null) {
                    err = rawErr.replace("\\\\", "\\\\\\\\").replace("'", "\\\\'").replace("\\n", " ").replace("\\r", " ");
                }
            }
            final WebView wv = getBridge() != null ? getBridge().getWebView() : null;
            if (wv != null) {
                final String js = "window.dispatchEvent(new CustomEvent('vistuno:native-player-closed', { detail: { positionSec: "
                        + posSec + ", durationSec: " + durSec + ", error: '" + err + "' } }));";
                wv.post(() -> {
                    wv.requestFocus();
                    wv.evaluateJavascript(js, null);
                });
            }
        }
    }

    private class VistunoNativeBridge {
        @JavascriptInterface
        public boolean isAvailable() {
            return true;
        }

        @JavascriptInterface
        public boolean play(
                final String url,
                final String title,
                final String subtitle,
                final boolean isLive,
                final long startMs,
                final int bufferSec
        ) {
            if (url == null || url.trim().isEmpty()) return false;
            runOnUiThread(() -> {
                Intent intent = new Intent(MainActivity.this, NativePlayerActivity.class);
                intent.putExtra(NativePlayerActivity.EXTRA_URL, url);
                intent.putExtra(NativePlayerActivity.EXTRA_TITLE, title != null ? title : "VISTUNO");
                intent.putExtra(NativePlayerActivity.EXTRA_SUBTITLE, subtitle != null ? subtitle : "");
                intent.putExtra(NativePlayerActivity.EXTRA_IS_LIVE, isLive);
                intent.putExtra(NativePlayerActivity.EXTRA_START_MS, startMs);
                intent.putExtra(NativePlayerActivity.EXTRA_BUFFER_SEC, bufferSec);
                startActivityForResult(intent, REQ_NATIVE_PLAYER);
            });
            return true;
        }

        @JavascriptInterface
        public boolean openExternal(final String url, final String title) {
            if (url == null || url.trim().isEmpty()) return false;
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_VIEW);
                    intent.setDataAndType(Uri.parse(url), "video/*");
                    intent.putExtra("title", title != null ? title : "VISTUNO");
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(Intent.createChooser(intent, "Abrir vídeo com..."));
                } catch (Exception ex) {
                    try {
                        Intent fallback = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                        fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(fallback);
                    } catch (Exception ignored) {
                        // ignore
                    }
                }
            });
            return true;
        }
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        WebView wv = getBridge() != null ? getBridge().getWebView() : null;
        if (wv != null && !wv.hasFocus()) {
            wv.requestFocus();
        }
        int keyCode = event.getKeyCode();
        int action = event.getAction();
        if (action == KeyEvent.ACTION_DOWN && keyCode == KeyEvent.KEYCODE_BACK) {
            if (wv != null) {
                wv.evaluateJavascript("if (window.__vistunoHandleTvBack) { window.__vistunoHandleTvBack(); } else { window.dispatchEvent(new CustomEvent('vistuno:tv-back', { cancelable: true })); }", null);
                return true;
            }
        }
        boolean isSpecialTvKey =
            keyCode == KeyEvent.KEYCODE_MENU ||
            keyCode == KeyEvent.KEYCODE_INFO ||
            keyCode == KeyEvent.KEYCODE_SEARCH ||
            keyCode == KeyEvent.KEYCODE_CHANNEL_UP ||
            keyCode == KeyEvent.KEYCODE_CHANNEL_DOWN ||
            keyCode == KeyEvent.KEYCODE_PROG_RED ||
            keyCode == KeyEvent.KEYCODE_PROG_GREEN ||
            keyCode == KeyEvent.KEYCODE_PROG_YELLOW ||
            keyCode == KeyEvent.KEYCODE_PROG_BLUE ||
            keyCode == KeyEvent.KEYCODE_GUIDE;
        if (isSpecialTvKey && wv != null && (action == KeyEvent.ACTION_DOWN || action == KeyEvent.ACTION_UP)) {
            String jsType = action == KeyEvent.ACTION_DOWN ? "keydown" : "keyup";
            boolean isRepeat = event.getRepeatCount() > 0;
            String js = "window.dispatchEvent(new KeyboardEvent('" + jsType + "', { key: 'Unidentified', keyCode: " + keyCode + ", which: " + keyCode + ", repeat: " + isRepeat + ", bubbles: true, cancelable: true }));";
            wv.evaluateJavascript(js, null);
            return true;
        }
        return super.dispatchKeyEvent(event);
    }
}
`;
  fs.writeFileSync(mainActivityPath, tvMainActivity, 'utf8');
  console.log('MainActivity.java patched with Native ExoPlayer bridge, External Intent & WebView GPU tuning.');
}
