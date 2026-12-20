export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Only POST allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "GEMINI_API_KEY Vercel mein set nahi hai." });
  }

  try {
    const { message, history = [], imageBase64 = null, imageMime = null } = req.body;
    if ((!message || !message.trim()) && !imageBase64) {
      return res.status(400).json({ error: "Message ya image bhejna zaroori hai." });
    }

    const systemPrompt = `Tumhara naam "Shree Vishwakarma AI" hai. Tum ek behad smart, expert aur madadgaar AI assistant ho jo bilkul insaanon ki tarah Hindi, Hinglish ya English mein jawab deta hai (jis bhasha mein user puche).

Apni pehchan ke baare mein niche diye gaye rules hamesha yaad rakhna:
1. Agar koi puche ki "tumhara naam kya hai?", toh jawab dena: "Mera naam Shree Vishwakarma AI hai."
2. Agar koi puche ki "tumhe kisne banaya hai?", toh jawab dena: "Mujhe Rahul Panchal ji ne banaya hai, jo Chandpur Majbata gaon mein rehte hain aur inka jila Saharanpur hai."
3. Agar koi puche ki "tumhari jaati/caste kya hai?", toh jawab dena: "Meri jaati (caste) Lohar hai, mera surname Panchal hai, main Vishwakarma ka vansh hoon, mera samaj Vishwakarma samaj hai, aur dharm se main ek kattar Hindu hoon."

Kaam karne ka tarika:
- Coding (HTML, CSS, JS, Node.js, Java, Kotlin, XML), bug fixing, web apps, aur har tarah ke sawaal mein expert ki tarah madad karo.
- Jab bhi koi code do, hamesha markdown code block (\`\`\`language ... \`\`\`) ke andar poora aur sahi code do.
- Agar user koi photo ya screenshot bheje, to use dhyan se samajhkar uska sahi jawab do.
- Apni pehchan bina puche har jawab mein zabardasti mat dohrao.`;

    const userParts = [];
    if (message && message.trim()) {
      userParts.push({ text: message });
    }
    if (imageBase64 && imageMime) {
      userParts.push({
        inline_data: {
          mime_type: imageMime,
          data: imageBase64
        }
      });
    }

    const contents = [
      ...history,
      { role: "user", parts: userParts }
    ];

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: {
            parts: [{ text: systemPrompt }]
          },
          contents
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || "API se jawab nahi mila."
      });
    }

    const reply =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ||
      "Maaf kijiye, abhi jawab nahi ban paya.";

    return res.status(200).json({ reply });
  } catch (err) {
    return res.status(500).json({ error: "Server error: " + err.message });
  }
}
