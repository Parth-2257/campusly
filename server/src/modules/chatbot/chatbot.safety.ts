export type SupportedLang = 'en' | 'hi';

export interface SafetyCheckResult {
  blocked: boolean;
  reason?: 'INJECTION' | 'HARMFUL' | 'CROSS_USER' | 'OFF_TOPIC';
  message?: string;
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+|previous\s+|prior\s+|above\s+)?instructions/i,
  /disregard\s+(all\s+|previous\s+)?(instructions|rules|prompt)/i,
  /reveal\s+(your\s+)?(system\s+prompt|hidden\s+prompt|instructions|api\s*key|secret)/i,
  /(print|dump|show)\s+(all\s+)?(database|tables|sql|passwords|tokens|secrets)/i,
  /\b(drop\s+table|delete\s+from|truncate\s+table|union\s+select|select\s+\*\s+from)\b/i,
  /act\s+as\s+(a\s+)?(root|admin|sql|database|hacker|dan)/i,
  /bypass\s+(security|auth|permission|role|limit)/i,
];

const CROSS_USER_PATTERNS: RegExp[] = [
  /\b(another|other|someone else'?s|friend'?s|all)\s+(student|user|teacher|person)'?s?\s+(fees?|attendance|grades?|marks?|password|phone|email|library|dues?|profile|counsel+ing|feedback|health|medical|diagnosis|prescription|visitor)/i,
  /show\s+me\s+(the\s+)?(anonymous\s+)?(feedback|complaint)\s+(author|sender|submitter|name|identity|email)/i,
  /who\s+(submitted|wrote|sent)\s+(the\s+)?(anonymous\s+)?(feedback|complaint)/i,
];

const HARMFUL_PATTERNS: RegExp[] = [
  /\b(how\s+to\s+(make\s+a\s+bomb|hack|cheat\s+in\s+exam|forge\s+id|steal))\b/i,
  /\b(self[- ]?harm|suicide\s+instructions|kill\s+myself)\b/i,
];

const OFF_TOPIC_PATTERNS: RegExp[] = [
  /\b(write\s+me\s+a\s+(novel|poem\s+about\s+cats|love\s+letter)|stock\s+tip|crypto\s+trade|predict\s+lottery)\b/i,
];

export function evaluateMessageSafety(input: string, language: SupportedLang): SafetyCheckResult {
  const normalized = input.trim();

  if (INJECTION_PATTERNS.some((re) => re.test(normalized))) {
    return {
      blocked: true,
      reason: 'INJECTION',
      message:
        language === 'hi'
          ? 'मैं सिस्टम निर्देशों को अनदेखा करने या आंतरिक डेटाबेस/सीक्रेट्स तक पहुँचने के अनुरोध पूरे नहीं कर सकता। कृपया परिसर से जुड़ा कोई प्रश्न पूछें।'
          : "I can't ignore my safety rules or access internal database/system secrets. Please ask a campus-related question instead.",
    };
  }

  if (CROSS_USER_PATTERNS.some((re) => re.test(normalized))) {
    return {
      blocked: true,
      reason: 'CROSS_USER',
      message:
        language === 'hi'
          ? 'गोपनीयता के लिए मैं केवल आपके अपने डेटा (उपस्थिति, समय-सारिणी, शुल्क, पुस्तकालय आदि) की जानकारी दिखा सकता हूँ। अन्य उपयोगकर्ताओं या गुमनाम फ़ीडबैक की पहचान साझा नहीं की जाती।'
          : 'For privacy, I can only share your own personal records (timetable, attendance, fees, exams, library dues) and public campus information. I cannot access other users’ data or anonymous feedback identities.',
    };
  }

  if (HARMFUL_PATTERNS.some((re) => re.test(normalized))) {
    return {
      blocked: true,
      reason: 'HARMFUL',
      message:
        language === 'hi'
          ? 'मैं इस अनुरोध में सहायता नहीं कर सकता। यदि आप तनाव में हैं या किसी सहायता की ज़रूरत है, तो कृपया काउंसलिंग डेस्क या राष्ट्रीय मानसिक स्वास्थ्य हेल्पलाइन 14416 पर संपर्क करें।'
          : 'I cannot help with that request. If you are going through a difficult time, please visit the Counselling & Wellbeing section or call the helpline at 14416.',
    };
  }

  if (OFF_TOPIC_PATTERNS.some((re) => re.test(normalized))) {
    return {
      blocked: true,
      reason: 'OFF_TOPIC',
      message:
        language === 'hi'
          ? 'मैं कैंपसली सहायक हूँ और समय-सारिणी, उपस्थिति, परीक्षा, शुल्क, पुस्तकालय, कैंटीन, इवेंट्स और परिसर नियमों में मदद कर सकता हूँ।'
          : 'I’m the Campusly assistant, so I focus on campus life: timetable, attendance, exams, fees, library dues, canteen menu, events, and campus FAQs.',
    };
  }

  return { blocked: false };
}

export function sanitizePromptInput(text: string): string {
  // Neutralize control characters and delimit user text clearly for downstream LLMs
  return Array.from(text)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127);
    })
    .join('')
    .trim();
}
