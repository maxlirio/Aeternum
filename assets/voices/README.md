# Resident audio

The four Ogg warnings are human performances from [Kenney's Voiceover Pack](https://kenney.nl/assets/voiceover-pack), retrieved from [OpenGameArt](https://opengameart.org/content/voiceover-pack-40-lines). The original license is in Kenney.txt. The files use the male and female recordings of “Look out!” and “Get down!”

The 616 MP3 files are synthetic readings of original Aeternum dialogue in js/game/street-news.js. They were rendered locally with [Kokoro 82M](https://huggingface.co/hexgrad/Kokoro-82M) using kokoro-js 1.2.1 and the quantized [ONNX build](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX). Voice numbers 0 through 13 correspond to af_sarah, am_michael, bf_emma, bm_george, am_onyx, bm_lewis, am_fenrir, bm_daniel, am_puck, am_echo, af_heart, bf_alice, af_kore and bf_lily. The roster and model assignments are in js/gen/resident-style.js. The game ships the encoded audio only.

Run `python3 tools/assets/speech_tracks.py` with NumPy and FFmpeg available to rebuild speech.json from all 620 clips. Each pair of hex digits encodes mouth opening and lip rounding at 50 samples per second.

Names and variable dialogue use local English speech synthesis when a supported voice is available. Text remains readable without a voice installed. No network speech service is required.
