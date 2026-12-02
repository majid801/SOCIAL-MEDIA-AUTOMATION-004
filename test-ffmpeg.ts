import { ffmpegService } from './server/services/ffmpeg.js';

async function main() {
  const health = await ffmpegService.checkHealth();
  console.log('FFMPEG HEALTH CHECK:', JSON.stringify(health));
}

main().catch(console.error);
