package com.octane.allocat;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/** Passes the sign-in return link to MainActivity, clearing the sign-in tab above it. */
public class AuthRedirectActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Intent in = getIntent();
        Intent out = new Intent(this, MainActivity.class);
        out.setAction(Intent.ACTION_VIEW);
        if (in != null) out.setData(in.getData());
        out.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        startActivity(out);
        finish();
    }
}
