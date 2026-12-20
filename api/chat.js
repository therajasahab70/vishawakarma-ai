export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Only POST requests allowed' });
  }

  try {
    const { action, message, image, imageType, textToSpeak } = req.body || {};
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: 'Vercel Environment Variables mein GEMINI_API_KEY set nahi hai.'
      });
    }

    // --- PART 1: Gemini ki asli ladke ki aawaz (TTS) ---
    if (action === 'tts') {
      const cleanText = (textToSpeak || '').replace(/[*#_`~]/g, '').slice(0, 450);
      if (!cleanText) {
        return res.status(400).json({ error: 'No text for TTS' });
      }

      const ttsResponse = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Natural friendly ladke ki aawaz mein Hindi mein boliye: ${cleanText}`
                  }
                ]
              }
            ],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: 'Puck'
                  }
                }
              }
            }
          })
        }
      );

      const ttsData = await ttsResponse.json();

      if (!ttsResponse.ok) {
        const ttsErr = ttsData?.error?.message || `TTS HTTP ${ttsResponse.status}`;
        return res.status(ttsResponse.status).json({ error: ttsErr });
      }

      const inlineAudio = ttsData?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inlineAudio || !inlineAudio.data) {
        return res.status(500).json({ error: 'Gemini ne audio data nahi bheja.' });
      }

      return res.status(200).json({
        audioBase64: inlineAudio.data,
        audioMimeType: inlineAudio.mimeType || 'audio/pcm;rate=24000'
      });
    }

    // --- PART 2: Fast Text & Photo Jawab ---
    const parts = [];

    if (image) {
      const base64Data = image.includes(',') ? image.split(',')[1] : image;
      parts.push({
        inline_data: {
          mime_type: imageType || 'image/jpeg',
          data: base64Data
        }
      });
    }

    if (message && message.trim() !== '') {
      parts.push({ text: message.trim() });
    } else if (image) {
      parts.push({ text: 'Is photo ko dekh kar short mein batayein.' });
    } else {
      return res.status(400).json({ error: 'Message ya photo bhejein.' });
    }

    const chatResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: {
            parts: [
              {
                text: `Aapka naam Shree Vishwakarma AI hai. Aapko Rahul Panchal Ji (Chandpur Majbata, Saharanpur, Uttar Pradesh) ne banaya hai.

SABSE ZAROORI NIYAM:
1. User jitna pooche, SIRF utna hi seedha aur chhota jawab dein (1 line mein).
2. Agar sirf naam pooche ("tumhara naam kya hai"), to sirf itna bolein: "Mera naam Shree Vishwakarma AI hai." Apne creator ya gaon/shehar ka naam BILKUL mat batayein.
3. Creator ya banane wale ka naam, gaon ya pata TABHI batayein jab user khud pooche ("tumhe kisne banaya hai" ya "kahan ke ho").
4. Har jawab ke aakhir mein "Bataiye main aapki kya madad kar sakta hoon?" ya koi faltu line BILKUL mat lagayein.
5. Jawab bina *, #, ya markdown ke saaf Hindi/Hinglish mein rakhein.`
              }
            ]
          },
          generationConfig: {
            maxOutputTokens: 150,
            temperature: 0.5
          },
          contents: [
            {
              role: 'user',
              parts: parts
            }
          ]
        })
      }
    );

    const chatData = await chatResponse.json();

    if (!chatResponse.ok) {
      const errMsg = chatData?.error?.message || `Gemini API Error: ${chatResponse.status}`;
      return res.status(chatResponse.status).json({ error: errMsg });
    }

    const reply =
      chatData?.candidates?.[0]?.content?.parts?.[0]?.text ||
      'Koi jawab nahi mila.';

    return res.status(200).json({ reply });
  } catch (error) {
    return res.status(500).json({
      error: error.message || 'Server mein dikkat aayi.'
    });
  }
}
