/** Shared formatting for the admin screens. Money is integer piasters (qurush). */

export const money = (piasters: number) => `${(piasters / 100).toLocaleString('en-US')} ج.م`

export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('ar-EG', {
    dateStyle: 'medium',
    timeStyle: 'short',
    calendar: 'gregory',
    numberingSystem: 'latn',
    timeZone: 'Africa/Cairo',
  }).format(new Date(iso))
