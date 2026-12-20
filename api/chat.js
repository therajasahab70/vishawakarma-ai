export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Only POST requests allowed' });
  }

  try {
    const { message, image, imageType, needVoice } = req.body || {};
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: 'Vercel Environment Variables mein GEMINI_API_KEY set nahi hai.'
      });
    }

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
      parts.push({ text: 'Is photo ko dekh kar Hindi/Hinglish mein batayein.' });
    } else {
      return res.status(400).json({ error: 'Message ya photo bhejein.' });
    }

    // 1. Gemini se jawab (text) lena
    const chatResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: {
            parts: [
              {
                text: 'Aapka naam Shree Vishwakarma AI hai. Aapko Rahul Panchal Ji (Chandpur Majbata, Saharanpur, Uttar Pradesh) ne banaya hai. Hamesha ek dost ki tarah saaf, natural aur aasaan Hindi/Hinglish mein chhote aur clear jawab dein. Voice chat ke liye jawab bina faltu markdown (*, #) ke seedhe bolne layak rakhein.'
              }
            ]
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
      'Koi jawab nahi mila, kripya dobara koshish karein.';

    // 2. Agar Voice Chat on hai, to Gemini ki asli ladke ki aawaz (TTS) banana
    let audioBase64 = null;
    let audioMimeType = null;

    if (needVoice) {
      try {
        const cleanText = reply.replace(/[*#_`~]/g, '').slice(0, 600);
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
                      text: `Bilkul natural aur friendly ladke ki aawaz mein Hindi mein boliye: ${cleanText}`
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

        if (ttsResponse.ok) {
          const ttsData = await ttsResponse.json();
          const inlineAudio =
            ttsData?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
          if (inlineAudio && inlineAudio.data) {
            audioBase64 = inlineAudio.data;
            audioMimeType = inlineAudio.mimeType || 'audio/pcm;rate=24000';
          }
        }
      } catch (ttsErr) {
        // Agar kisi wajah se TTS fail ho jaye to text reply fir bhi jayega
        console.error('TTS error:', ttsErr);
      }
    }

    return res.status(200).json({ reply, audioBase64, audioMimeType });
  } catch (error) {
    return res.status(500).json({
      error: error.message || 'Server mein dikkat aayi.'
    });
  }
}
