// 記録日時の編集用の変換。表示は Asia/Tokyo 固定なので、入力欄の値も端末の
// タイムゾーンではなく Asia/Tokyo の壁時計として読み書きする。日本は夏時間が
// なくオフセットは常に +09:00 のため、入力値へそのまま付けて往復できる。
const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** ISO 文字列（オフセット付き）を Asia/Tokyo の `YYYY-MM-DDTHH:mm` に変換する。 */
export function tokyoDateTimeInputValue(at: string): string {
  const values: Record<string, string> = {};
  for (const part of parts.formatToParts(new Date(at))) values[part.type] = part.value;
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}

/** ISO 文字列を Asia/Tokyo の日付欄の値 `YYYY-MM-DD` に変換する。 */
export function tokyoDateInputValue(at: string): string {
  return tokyoDateTimeInputValue(at).slice(0, 10);
}

/** ISO 文字列を Asia/Tokyo の時刻欄の値 `HH:mm` に変換する。 */
export function tokyoTimeInputValue(at: string): string {
  return tokyoDateTimeInputValue(at).slice(11);
}

/** 日付欄と時刻欄の値を Asia/Tokyo の壁時計として合成し、オフセット付き ISO 文字列に戻す。 */
export function recordAtFromTokyoParts(date: string, time: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) throw Error('日時を確認してください');
  return recordAtFromTokyoInput(`${date}T${time}`);
}

/** 入力欄の値を Asia/Tokyo の壁時計と解釈し、オフセット付き ISO 文字列に戻す。 */
export function recordAtFromTokyoInput(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw Error('日時を確認してください');
  const at = `${value}:00+09:00`;
  // 2月30日のような存在しない日時は、往復変換で元に戻らないことで弾く。
  if (Number.isNaN(Date.parse(at)) || tokyoDateTimeInputValue(at) !== value) throw Error('日時を確認してください');
  return at;
}

/**
 * 設定済み日時のダイジェスト表示（例: `11/1 9:03`）。月・日・時は
 * ゼロ埋めせず、分だけ2桁にそろえる。年は Asia/Tokyo の今年と
 * 違う場合だけ先頭に付ける（例: `2027/11/1 9:03`）。
 */
export function tokyoDigestLabel(at: string, now = new Date()): string {
  const [date, time] = tokyoDateTimeInputValue(at).split('T');
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const thisYear = Number(tokyoDateInputValue(now.toISOString()).slice(0, 4));
  const hm = `${hour}:${String(minute).padStart(2, '0')}`;
  return year === thisYear ? `${month}/${day} ${hm}` : `${year}/${month}/${day} ${hm}`;
}

/** journal.ts の entrySchema と同じ上限（時計のずれとして1分まで許容）。 */
export function assertRecordAtNotFuture(at: string, now = new Date()): void {
  if (Date.parse(at) > now.getTime() + 60000) throw Error('未来の時刻には記録できません');
}
