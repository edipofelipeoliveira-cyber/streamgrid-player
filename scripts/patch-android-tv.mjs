import fs from 'node:fs';
import path from 'node:path';

/**
 * Configures the generated Capacitor Android project for 10-foot Android TV / Google TV:
 * 1. Allows cleartext HTTP & custom network security config for user IPTV lists/streams.
 * 2. Installs the official VISTUNO app icon and 16:9 Android TV Leanback banner.
 * 3. Registers Android TV LEANBACK_LAUNCHER, banner, and optional touchscreen features.
 * 4. Patches MainActivity.java so WebView grabs D-Pad focus immediately on boot,
 *    allows video playback without touch gesture, and routes hardware Back cleanly.
 */

const resDir = 'android/app/src/main/res';
const manifestPath = 'android/app/src/main/AndroidManifest.xml';
const xmlDir = path.join(resDir, 'xml');
const drawableDir = path.join(resDir, 'drawable');
fs.mkdirSync(xmlDir, { recursive: true });
fs.mkdirSync(drawableDir, { recursive: true });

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

  // Remove default Capacitor adaptive icon XMLs so our crisp full-bleed PNG icon is used directly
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

// 3. Patch AndroidManifest.xml
let xml = fs.readFileSync(manifestPath, 'utf8');
const bannerAttr = fs.existsSync(tvBannerSrc)
  ? 'android:banner="@drawable/tv_banner"'
  : 'android:banner="@mipmap/ic_launcher"';

if (!xml.includes('android:usesCleartextTraffic')) {
  xml = xml.replace(
    '<application',
    `<application android:usesCleartextTraffic="true" android:hardwareAccelerated="true" ${bannerAttr}`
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

fs.writeFileSync(manifestPath, xml, 'utf8');
console.log('AndroidManifest.xml & network_security_config.xml patched successfully.');

// 4. Patch MainActivity.java for native Android TV D-Pad & stepped Back routing
const mainActivityPath = 'android/app/src/main/java/com/vistuno/play/MainActivity.java';
if (fs.existsSync(mainActivityPath)) {
  const tvMainActivity = `package com.vistuno.play;

import android.os.Bundle;
import android.view.KeyEvent;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView wv = getBridge() != null ? getBridge().getWebView() : null;
        if (wv != null) {
            wv.setFocusable(true);
            wv.setFocusableInTouchMode(true);
            wv.requestFocus();
            wv.getSettings().setMediaPlaybackRequiresUserGesture(false);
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
        // Forward special Android TV remote buttons (Menu, Info, Search, Channel +/-, Color keys) cleanly into JS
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
  console.log('MainActivity.java patched for native Android TV D-Pad & stepped Back routing.');
}
