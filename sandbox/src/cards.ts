// PayLab test kartları.
// Bu kartlar docs/TEST-KARTLARI.md içinde dokümante edilmiştir.

export type CardType = 'CREDIT' | 'DEBIT';
export type Brand = 'VISA' | 'MASTERCARD' | 'TROY' | 'UNKNOWN';

export interface CardProfile {
  pan: string;
  brand: Brand;
  type: CardType;
  country: string;
  label: string;
  /** Issuer'ın döneceği yanıt kodu ('00' = onay) */
  responseCode: string;
  /** Kart limiti (kuruş). Aşılırsa 51 döner. */
  limit?: number;
  /** Issuer yanıt gecikmesi (ms) */
  delayMs?: number;
  /** ACS her durumda 3DS doğrulamasını reddeder */
  acsAlwaysFails?: boolean;
}

export const TEST_CARDS: CardProfile[] = [
  { pan: '4155650100416111', brand: 'VISA', type: 'CREDIT', country: 'TR', label: 'Visa Kredi - Onay', responseCode: '00' },
  { pan: '5400610000000019', brand: 'MASTERCARD', type: 'CREDIT', country: 'TR', label: 'Mastercard Kredi - Onay', responseCode: '00' },
  { pan: '9792000000000011', brand: 'TROY', type: 'DEBIT', country: 'TR', label: 'Troy Banka Kartı - Onay', responseCode: '00' },
  { pan: '5400610000000829', brand: 'MASTERCARD', type: 'DEBIT', country: 'TR', label: 'Mastercard Banka Kartı - Onay', responseCode: '00' },
  { pan: '4111110000000500', brand: 'VISA', type: 'CREDIT', country: 'TR', label: 'Visa Kredi - 500,00 TL limitli', responseCode: '00', limit: 50000 },
  { pan: '4000056655665556', brand: 'VISA', type: 'CREDIT', country: 'US', label: 'Visa Kredi (Yabancı, ABD) - Onay', responseCode: '00' },
  { pan: '4155650000000056', brand: 'VISA', type: 'CREDIT', country: 'TR', label: 'Visa Kredi - Yetersiz bakiye (51)', responseCode: '51' },
  { pan: '5400610000000506', brand: 'MASTERCARD', type: 'CREDIT', country: 'TR', label: 'Mastercard Kredi - Onaylanmadı (05)', responseCode: '05' },
  { pan: '4155650000000437', brand: 'VISA', type: 'CREDIT', country: 'TR', label: 'Visa Kredi - Çalıntı kart (43)', responseCode: '43' },
  { pan: '4155650000000544', brand: 'VISA', type: 'CREDIT', country: 'TR', label: 'Visa Kredi - Süresi dolmuş kart (54)', responseCode: '54' },
  { pan: '4155650000000916', brand: 'VISA', type: 'CREDIT', country: 'TR', label: 'Visa Kredi - Banka yanıt vermiyor (91, 5 sn gecikme)', responseCode: '91', delayMs: 5000 },
  { pan: '5400610000003336', brand: 'MASTERCARD', type: 'CREDIT', country: 'TR', label: 'Mastercard Kredi - 3DS doğrulaması başarısız', responseCode: '00', acsAlwaysFails: true },
];

export const RESPONSE_MESSAGES: Record<string, string> = {
  '00': 'Onaylandı',
  '05': 'İşlem onaylanmadı',
  '14': 'Geçersiz kart numarası',
  '43': 'Çalıntı kart, karta el koyunuz',
  '51': 'Yetersiz bakiye / limit',
  '54': 'Kartın son kullanma tarihi geçmiş',
  '82': 'CVV hatalı',
  '91': 'Kartı veren banka yanıt vermiyor',
};

export function luhnValid(pan: string): boolean {
  if (!/^\d{12,19}$/.test(pan)) return false;
  let sum = 0;
  const digits = pan.split('').reverse().map(Number);
  for (let i = 0; i < digits.length; i++) {
    let d = digits[i];
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

export function detectBrand(pan: string): Brand {
  if (pan.startsWith('9792')) return 'TROY';
  if (pan.startsWith('4')) return 'VISA';
  if (/^5[1-5]/.test(pan) || /^2[2-7]/.test(pan)) return 'MASTERCARD';
  return 'UNKNOWN';
}

export function findCard(pan: string): CardProfile | undefined {
  return TEST_CARDS.find((c) => c.pan === pan);
}

export function maskPan(pan: string): string {
  if (!pan || pan.length < 10) return '****';
  return pan.slice(0, 6) + '*'.repeat(pan.length - 10) + pan.slice(-4);
}
