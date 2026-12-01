import { describe, expect, it } from 'vitest';
import { parseBankSms } from './parser';

// Real Emirates Islamic message formats .
const CARD = `عملية دفع ببطاقة الخصم
المنتهية بالرقم: 1234
لدى: ENOC-SITE NO-1080, DUBAI
المبلغ: AED 42.00
التاريخ: 02/12/2026, 01:12
الرصيد المتوفر: AED 3,506.52`;

describe('Emirates Islamic Arabic SMS', () => {
  it('debit card purchase', () => {
    expect(parseBankSms(CARD)).toMatchObject({
      kind: 'card', amount: 42, currency: 'AED', direction: 'debit',
      merchant: 'ENOC-SITE NO-1080', balance: 3506.52, cardLast4: '1234', account: null,
    });
    expect(new Date(parseBankSms(CARD)!.date!)).toEqual(new Date(2026, 11, 2, 1, 12));
  });

  it('same message with line breaks lost', () => {
    const flat =
      'عملية دفع ببطاقة الخصمالمنتهية بالرقم: 1234لدى: ENOC-SITE NO-1080, DUBAIالمبلغ: AED 42.00التاريخ: 02/12/2026, 01:12الرصيد المتوفر: AED 3,506.52';
    expect(parseBankSms(flat)).toMatchObject({
      kind: 'card', amount: 42, merchant: 'ENOC-SITE NO-1080', balance: 3506.52, cardLast4: '1234',
    });
  });

  it('card payment to XTB', () => {
    const p = parseBankSms(`عملية دفع ببطاقة الخصم
المنتهية بالرقم: 1234
لدى: XTB, Dubai
المبلغ: AED 2,000.00
التاريخ: 01/12/2026, 15:26
الرصيد المتوفر: AED 47.83`)!;
    expect(p).toMatchObject({ kind: 'card', merchant: 'XTB', amount: 2000, balance: 47.83 });
  });

  it('incoming transfer', () => {
    const p = parseBankSms(`تم إستلام حوالة
المبلغ: AED 8,385.32
إلى حساب: 111XXX11XXX01
التاريخ: 15:32 01/12/2026
الرصيد المتوفر: AED 8,433.15`)!;
    expect(p).toMatchObject({
      kind: 'incoming', amount: 8385.32, direction: 'credit', account: '111XXX11XXX01',
      balance: 8433.15, merchant: 'Incoming transfer',
    });
    expect(new Date(p.date!)).toEqual(new Date(2026, 11, 1, 15, 32));
  });

  it('online transfer out of an account', () => {
    expect(parseBankSms(`تحويل عبر الخدمة المصرفية الإلكترونية
المبلغ: AED 4,433.15
من حساب: 111XXX11XXX01
التاريخ: 15:35 01/12/2026
الرصيد الحالي: AED 4,000.00`)).toMatchObject({
      kind: 'transfer', amount: 4433.15, direction: 'debit', account: '111XXX11XXX01', balance: 4000,
    });
  });

  it('online transfer into an account', () => {
    expect(parseBankSms(`تحويل عبر الخدمة المصرفية الإلكترونية
المبلغ: AED 4,433.15
إلى حساب: 222XXX22XXX02
التاريخ: 15:35 01/12/2026
الرصيد الحالي: AED 4,480.51`)).toMatchObject({
      kind: 'transfer', amount: 4433.15, direction: 'credit', account: '222XXX22XXX02', balance: 4480.51,
    });
  });

  it('ignores promotional / service messages', () => {
    expect(parseBankSms('لقد تمت معالجة الطلب الذي تقدمت به لإيقاف استلام العروض الترويجية من الإمارات الإسلامي بنجاح')).toBeNull();
    expect(parseBankSms('')).toBeNull();
  });
});

describe('other senders', () => {
  it('xCube deposit notice', () => {
    expect(parseBankSms('AED 4,958.35 was successfully deposited to your xCube account.')).toMatchObject({
      kind: 'broker_deposit', amount: 4958.35, merchant: 'xCube', direction: 'debit',
    });
  });

  it('generic English purchase still parses', () => {
    expect(
      parseBankSms('Your card ending 1234 was used for AED 85.00 at TALABAT on 01/12/26. Available balance AED 4,200.00.'),
    ).toMatchObject({ amount: 85, direction: 'debit', merchant: 'TALABAT', balance: 4200 });
  });

  it('ignores OTP and declined messages', () => {
    expect(parseBankSms('Your OTP for purchase of AED 150.00 at NOON is 123456. Do not share.')).toBeNull();
    expect(parseBankSms('Transaction of AED 80.00 at ENOC was declined due to insufficient funds.')).toBeNull();
  });
});
