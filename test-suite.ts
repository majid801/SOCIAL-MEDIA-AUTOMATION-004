import http from 'http';

function post(path: string, payload: any): Promise<any> {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(payload);
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: 4000,
        path,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
        },
      },
      (res) => {
        let body = '';
        res.on('data', (d) => (body += d));
        res.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch {
            resolve({ raw: body, statusCode: res.statusCode });
          }
        });
      }
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function get(path: string): Promise<any> {
  return new Promise((resolve, reject) => {
    http.get(`http://127.0.0.1:4000${path}`, (res) => {
      let body = '';
      res.on('data', (d) => (body += d));
      res.on('end', () => {
        try {
          resolve(JSON.parse(body));
        } catch {
          resolve({ raw: body, statusCode: res.statusCode });
        }
      });
    }).on('error', reject);
  });
}

async function runTests() {
  console.log('=== TEST 1: Health & System Diagnostics ===');
  const health = await get('/api/health');
  console.log('Health check response:', JSON.stringify(health));

  console.log('\n=== TEST 2: AI Voiceover (TTS) ===');
  const voice = await post('/api/generate/voiceover', {
    text: 'Welcome to AI Media Studio. Your media is being rendered with full automated workflow.',
    language: 'en',
  });
  console.log('Voice result:', voice?.success, voice?.media?.url);

  console.log('\n=== TEST 3: AI Background Music & Audio ===');
  const audio = await post('/api/generate/audio', {
    type: 'music',
    genre: 'cinematic',
    duration: 5,
  });
  console.log('Audio result:', audio?.success, audio?.media?.url);

  console.log('\n=== TEST 4: AI Image Generation (Flux Engine) ===');
  const img = await post('/api/generate/image', {
    prompt: 'futuristic robotic intelligence core, glowing neon cables, cinematic 8k',
    aspectRatio: '1:1',
    model: 'flux',
    count: 1,
  });
  console.log('Image result:', img?.success, img?.media?.url);

  console.log('\n=== TEST 5: AI Text-to-Video ===');
  const video = await post('/api/generate/text-to-video', {
    prompt: 'Cinematic cyberpunk aerial flythrough at dusk',
    duration: 3,
    aspectRatio: '16:9',
    musicGenre: 'cyberpunk',
  });
  console.log('Video result:', video?.success, video?.media?.url, 'duration:', video?.media?.duration);

  console.log('\n=== TEST 6: AI Instagram Reel (Complete Automated Pipeline) ===');
  const reel = await post('/api/generate/reels', {
    topic: 'Why speed and execution beat perfection in 2026',
    niche: 'Motivation',
    musicGenre: 'cinematic',
    voiceLanguage: 'en',
    subtitles: true,
  });
  console.log('Reel result:', reel?.success, reel?.media?.url, 'duration:', reel?.media?.duration);

  console.log('\n=== TEST 7: Send to AutoSocial AI Bridge ===');
  const targetMedia = reel?.media || video?.media || img?.media;
  if (targetMedia) {
    const sendRes = await post('/api/integration/send', {
      mediaId: targetMedia.id,
      title: 'Viral Instagram Reel from AI Media Studio',
      customCaption: 'Generated with AI Media Studio.\n\nReady for Instagram publishing via AutoSocial AI.',
      customHashtags: ['#ai', '#creatoreconomy', '#reels', '#autosocial'],
    });
    console.log('AutoSocial send response:', JSON.stringify(sendRes));
  }

  console.log('\n=== TEST 8: Media Library Listing ===');
  const mediaList = await get('/api/media');
  console.log('Total media items stored in database:', mediaList?.media?.length);

  console.log('\nALL TESTS EXECUTED SUCCESSFULLY!');
}

runTests().catch(console.error);
