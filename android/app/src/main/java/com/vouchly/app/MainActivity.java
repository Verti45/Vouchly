package com.vouchly.app;

import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.animation.LinearInterpolator;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.ImageView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
  private FrameLayout splashOverlay;
  private ObjectAnimator spinAnimator;

  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);

    if (this.bridge != null && this.bridge.getWebView() != null) {
      this.bridge.getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
    }

    // Show an instant native rotating Okapi logo overlay while the WebView loads
    splashOverlay = new FrameLayout(this);
    splashOverlay.setBackgroundColor(Color.parseColor("#09090B"));
    splashOverlay.setClickable(true);

    float density = getResources().getDisplayMetrics().density;
    int logoSize = Math.round(88 * density);

    ImageView logo = new ImageView(this);
    logo.setImageResource(R.mipmap.ic_launcher);
    FrameLayout.LayoutParams logoParams = new FrameLayout.LayoutParams(logoSize, logoSize);
    logoParams.gravity = Gravity.CENTER;
    splashOverlay.addView(logo, logoParams);

    addContentView(
      splashOverlay,
      new ViewGroup.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.MATCH_PARENT
      )
    );

    spinAnimator = ObjectAnimator.ofFloat(logo, "rotation", 0f, 360f);
    spinAnimator.setDuration(1800);
    spinAnimator.setRepeatCount(ValueAnimator.INFINITE);
    spinAnimator.setInterpolator(new LinearInterpolator());
    spinAnimator.start();

    if (this.bridge != null) {
      this.bridge.addWebViewListener(new WebViewListener() {
        @Override
        public void onPageLoaded(WebView webView) {
          hideSplashOverlay();
        }
      });
    }

    // Safety fallback so overlay never gets stuck
    splashOverlay.postDelayed(this::hideSplashOverlay, 8000);
  }

  private void hideSplashOverlay() {
    runOnUiThread(() -> {
      if (splashOverlay == null) return;
      FrameLayout overlay = splashOverlay;
      splashOverlay = null;
      overlay.animate()
        .alpha(0f)
        .setDuration(250)
        .withEndAction(() -> {
          if (spinAnimator != null) {
            spinAnimator.cancel();
            spinAnimator = null;
          }
          if (overlay.getParent() instanceof ViewGroup) {
            ((ViewGroup) overlay.getParent()).removeView(overlay);
          }
        })
        .start();
    });
  }
}
