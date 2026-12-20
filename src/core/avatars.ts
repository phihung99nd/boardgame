export interface AvatarOption {
  id: string;
  label: string;
  emoji: string;
  bgClass: string;
}

export const AVATARS: readonly AvatarOption[] = [
  { id: 'fox', label: 'Cáo Nhanh Nhẹn', emoji: '🦊', bgClass: 'bg-orange-200' },
  { id: 'cat', label: 'Mèo Lém Lỉnh', emoji: '🐱', bgClass: 'bg-amber-200' },
  { id: 'dog', label: 'Cún Trung Thành', emoji: '🐶', bgClass: 'bg-yellow-200' },
  { id: 'panda', label: 'Gấu Trúc', emoji: '🐼', bgClass: 'bg-emerald-200' },
  { id: 'rabbit', label: 'Thỏ Ngọc', emoji: '🐰', bgClass: 'bg-pink-200' },
  { id: 'bear', label: 'Gấu Nâu', emoji: '🐻', bgClass: 'bg-stone-300' },
  { id: 'frog', label: 'Ếch Xanh', emoji: '🐸', bgClass: 'bg-lime-200' },
  { id: 'lion', label: 'Sư Tử', emoji: '🦁', bgClass: 'bg-yellow-300' },
  { id: 'tiger', label: 'Hổ Vằn', emoji: '🐯', bgClass: 'bg-orange-300' },
  { id: 'koala', label: 'Gấu Túi', emoji: '🐨', bgClass: 'bg-slate-200' },
  { id: 'penguin', label: 'Chim Cánh Cụt', emoji: '🐧', bgClass: 'bg-sky-200' },
  { id: 'owl', label: 'Cú Mèo', emoji: '🦉', bgClass: 'bg-indigo-200' },
  { id: 'unicorn', label: 'Kỳ Lân', emoji: '🦄', bgClass: 'bg-purple-200' },
  { id: 'dragon', label: 'Rồng Con', emoji: '🐲', bgClass: 'bg-teal-200' },
  { id: 'octopus', label: 'Bạch Tuộc', emoji: '🐙', bgClass: 'bg-rose-200' },
  { id: 'robot', label: 'Rô-bốt', emoji: '🤖', bgClass: 'bg-cyan-200' },
];

export function isValidAvatarId(id: string): boolean {
  return AVATARS.some((avatar) => avatar.id === id);
}
