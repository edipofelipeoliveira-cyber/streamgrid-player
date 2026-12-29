import fs from 'node:fs';
import path from 'node:path';

/**
 * Configures the generated Capacitor Android project for 10-foot Android TV / Google TV:
 * 1. Allows cleartext HTTP & custom network security config for user IPTV lists/streams.
 * 2. Registers Android TV LEANBACK_LAUNCHER, banner, and optional touchscreen features.
 * 3. Patches MainActivity.java so WebView grabs D-Pad focus immediately on boot,
 *    allows video playback without touch gesture, and routes hardware Back to JS cleanly.
 */

const manifestPath = 'android/app/src/main/AndroidManifest.xml';
const xmlDir = 'android/app/src/main/res/xml';
fs.mkdirSync(xmlDir, { recursive: true });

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

let xml = fs.readFileSync(manifestPath, 'utf8');

if (!xml.includes('android:usesCleartextTraffic')) {
  xml = xml.replace(
    '<application',
    '<application android:usesCleartextTraffic="true" android:hardwareAccelerated="true" android:banner="@mipmap/ic_launcher"'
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
        if (event.getAction() == KeyEvent.ACTION_DOWN && event.getKeyCode() == KeyEvent.KEYCODE_BACK) {
            if (wv != null) {
                wv.evaluateJavascript("window.dispatchEvent(new CustomEvent('vistuno:tv-back', { cancelable: true }));", null);
                return true;
            }
        }
        return super.dispatchKeyEvent(event);
    }
}
`;
  fs.writeFileSync(mainActivityPath, tvMainActivity, 'utf8');
  console.log('MainActivity.java patched for native Android TV D-Pad & Back routing.');
}
