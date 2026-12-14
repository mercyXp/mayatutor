import { TargetLanguage } from '../types';
import { playTextToSpeech } from '../services/gemini';

const BCP47: Record<TargetLanguage, string> = {
  [TargetLanguage.English]: 'en-US',
  [TargetLanguage.Mandarin]: 'zh-CN',
  [TargetLanguage.Hindi]: 'hi-IN',
  [TargetLanguage.Spanish]: 'es-ES',
  [TargetLanguage.Arabic]: 'ar-SA',
  [TargetLanguage.French]: 'fr-FR',
  [TargetLanguage.Bengali]: 'bn-BD',
  [TargetLanguage.Portuguese]: 'pt-BR',
  [TargetLanguage.Russian]: 'ru-RU',
  [TargetLanguage.Urdu]: 'ur-PK',
  [TargetLanguage.Indonesian]: 'id-ID',
  [TargetLanguage.German]: 'de-DE',
  [TargetLanguage.Japanese]: 'ja-JP',
  [TargetLanguage.NigerianPidgin]: 'en-NG',
  [TargetLanguage.Marathi]: 'mr-IN',
  [TargetLanguage.Telugu]: 'te-IN',
  [TargetLanguage.Swahili]: 'sw-KE',
  [TargetLanguage.Korean]: 'ko-KR',
  [TargetLanguage.Italian]: 'it-IT',
  [TargetLanguage.Turkish]: 'tr-TR',
  [TargetLanguage.Vietnamese]: 'vi-VN',
};

export function languageCode(language: TargetLanguage): string {
  return BCP47[language] || 'en-US';
}

function matchingVoice(code: string): SpeechSynthesisVoice | undefined {
  if (typeof window === 'undefined' || !window.speechSynthesis) return undefined;
  const prefix = code.slice(0, 2).toLowerCase();
  return window.speechSynthesis.getVoices().find((voice) => voice.lang.toLowerCase().startsWith(prefix));
}

export async function pronounce(text: string, language: TargetLanguage): Promise<'browser' | 'gemini' | 'failed'> {
  const spoken = text.trim();
  if (!spoken) return 'failed';
  const code = languageCode(language);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const voices = canSpeak ? window.speechSynthesis.getVoices() : [];
  const voice = matchingVoice(code);
  const browserCanSayIt = canSpeak && (voices.length === 0 || Boolean(voice));

  if (browserCanSayIt) {
    const heard = await new Promise<boolean>((resolve) => {
      const utterance = new SpeechSynthesisUtterance(spoken);
      utterance.lang = code;
      utterance.rate = 0.88;
      if (voice) utterance.voice = voice;
      utterance.onend = () => resolve(true);
      utterance.onerror = () => resolve(false);
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    });
    if (heard) return 'browser';
  }

  const spoke = await playTextToSpeech(spoken);
  return spoke ? 'gemini' : 'failed';
}
