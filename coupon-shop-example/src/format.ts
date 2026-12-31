const DAY = 24 * 60 * 60 * 1000;
const KOREA = 9 * 60 * 60 * 1000;

export function won(amount: number) {
  return `${amount.toLocaleString("ko-KR")}원`;
}

/** 한국 시간의 날짜예요. 브라우저 시간대가 달라도 만료일이 같아야 해서 직접 계산해요. */
export function toDate(time: number) {
  return new Date(time + KOREA).toISOString().slice(0, 10);
}

/** 한국 시간의 "YYYY-MM-DD HH:mm" */
export function toDateTime(time: number) {
  return new Date(time + KOREA).toISOString().slice(0, 16).replace("T", " ");
}

/** "2027-01-10T23:50" 같은 한국 시간을 밀리초로 바꿔요. */
export function fromKoreanTime(text: string) {
  return new Date(`${text}:00+09:00`).getTime();
}

export function addDays(date: string, days: number) {
  return new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
}
