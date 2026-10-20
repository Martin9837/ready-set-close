"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * The one place the Admin SDK gets initialised.
 *
 * It used to be a bare `admin.initializeApp()` at the top of index.ts, which
 * works on Firebase and in the emulator because both supply default
 * credentials from the environment. Netlify supplies nothing, so the same call
 * there throws on the first Firestore read with an error that points at
 * authentication rather than at configuration.
 *
 * Both paths now run through here:
 *
 *   * `FIREBASE_SERVICE_ACCOUNT` set  — parse it and use an explicit
 *     credential. This is how Netlify authenticates.
 *   * not set — fall back to application default credentials, which is
 *     Firebase Functions and the local emulator.
 *
 * The guard on `admin.apps.length` matters because the Netlify entry point
 * imports several modules that each pull this in, and a second
 * `initializeApp()` throws `app/duplicate-app`.
 */
const admin = __importStar(require("firebase-admin"));
if (!admin.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (raw) {
        let parsed;
        try {
            parsed = JSON.parse(raw);
        }
        catch (_a) {
            // Worth failing loudly. The usual cause is pasting the key into the
            // Netlify UI with the surrounding quotes, or with newlines mangled, and
            // the symptom otherwise is every call returning "internal" with nothing
            // in the logs to say why.
            throw new Error('FIREBASE_SERVICE_ACCOUNT is set but is not valid JSON. Paste the '
                + 'whole service-account file contents, unquoted.');
        }
        admin.initializeApp({ credential: admin.credential.cert(parsed) });
    }
    else {
        admin.initializeApp();
    }
}
exports.default = admin;
//# sourceMappingURL=adminApp.js.map