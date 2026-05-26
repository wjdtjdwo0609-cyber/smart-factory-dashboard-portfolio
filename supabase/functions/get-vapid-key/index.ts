import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Web Push VAPID key generation using Web Crypto API
async function generateVapidKeys() {
  const keyPair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"]
  );

  const publicKeyJwk = await crypto.subtle.exportKey("jwk", keyPair.publicKey);
  const privateKeyJwk = await crypto.subtle.exportKey("jwk", keyPair.privateKey);

  // Convert JWK to URL-safe base64 for applicationServerKey
  const publicKeyBase64 = urlBase64FromJwk(publicKeyJwk);
  const privateKeyBase64 = privateKeyJwk.d!;

  return { publicKey: publicKeyBase64, privateKey: privateKeyBase64, publicKeyJwk, privateKeyJwk };
}

function urlBase64FromJwk(jwk: JsonWebKey): string {
  // Combine x and y coordinates for the uncompressed public key
  const x = base64UrlToUint8Array(jwk.x!);
  const y = base64UrlToUint8Array(jwk.y!);
  const publicKey = new Uint8Array(65);
  publicKey[0] = 0x04; // uncompressed point
  publicKey.set(x, 1);
  publicKey.set(y, 33);
  return uint8ArrayToBase64Url(publicKey);
}

function base64UrlToUint8Array(base64Url: string): Uint8Array {
  const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob(base64 + padding);
  return new Uint8Array([...raw].map((c) => c.charCodeAt(0)));
}

function uint8ArrayToBase64Url(arr: Uint8Array): string {
  let binary = "";
  for (const byte of arr) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Check if VAPID keys already exist
    const { data: config } = await supabase
      .from("app_config")
      .select("vapid_public_key, vapid_private_key")
      .eq("id", 1)
      .single();

    if (config?.vapid_public_key && config?.vapid_private_key) {
      return new Response(
        JSON.stringify({ publicKey: config.vapid_public_key }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Generate new VAPID keys
    const keys = await generateVapidKeys();

    // Store keys (private key stored as JWK JSON for later use)
    const { error } = await supabase
      .from("app_config")
      .update({
        vapid_public_key: keys.publicKey,
        vapid_private_key: JSON.stringify(keys.privateKeyJwk),
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);

    if (error) {
      throw new Error(`Failed to store VAPID keys: ${error.message}`);
    }

    return new Response(
      JSON.stringify({ publicKey: keys.publicKey }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error in get-vapid-key:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
