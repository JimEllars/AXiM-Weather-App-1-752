import { createClient } from '@supabase/supabase-js';

const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'mp4', 'webm', 'mov', 'bin']);
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50MB, matches the Submit page copy

const jsonError = (message, status) =>
  new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });

export async function onRequestPost({ request, env }) {
  const authHeader = request.headers.get('Authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    return jsonError('Unauthorized', 401);
  }

  const supabaseUrl = env.VITE_SUPABASE_URL || 'https://pvbcdndqjguzqeafhwhw.supabase.co';
  const supabaseAnonKey = env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseAnonKey) {
    console.error('Missing VITE_SUPABASE_ANON_KEY - refusing upload');
    return jsonError('Server configuration error', 500);
  }

  try {
    // The client sends its Supabase session token. Verify it is a real, active session
    // before anything is written to the R2 bucket.
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return jsonError('Unauthorized', 401);
    }

    const formData = await request.formData();
    const file = formData.get('file');

    if (!file) {
      return jsonError('No file provided', 400);
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return jsonError('File too large', 413);
    }

    const arrayBuffer = await file.arrayBuffer();

    // Generate a unique filename to prevent collisions. The extension is allowlisted so an
    // uploaded file can never be served back as .html / .svg from the public R2 domain.
    const rawExt = file.name && file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : 'bin';
    const ext = ALLOWED_EXTENSIONS.has(rawExt) ? rawExt : 'bin';
    const filename = `${crypto.randomUUID()}.${ext}`;

    // Push the file into AXiM R2 bucket
    await env.AXIM_R2_BUCKET.put(filename, arrayBuffer, {
      httpMetadata: { contentType: file.type }
    });

    // Return the public R2 URL with Cloudflare Image optimization support
    const publicR2Domain = env.PUBLIC_R2_URL || 'https://axim-r2.example.com';
    // Format returned R2 media URLs to support Cloudflare Image CDN resize parameters
    // Cloudflare Image Resizing typically works via /cdn-cgi/image/ parameters
    const mediaUrl = `${publicR2Domain}/cdn-cgi/image/width=800,quality=85/${filename}`;

    return new Response(JSON.stringify({ mediaUrl }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: 'Internal Server Error', details: error.message }), { status: 500 });
  }
}
