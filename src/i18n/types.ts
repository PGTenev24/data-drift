import type { bg } from './messages/bg';

/** Същата форма като българския речник, но със string стойности. */
type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };
export type Messages = Widen<typeof bg>;

type Paths<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Paths<T[K], `${P}${K}.`>;
}[keyof T & string];

/** Всички ключове: 'zone.paidUntil', 'errors.NETWORK' и т.н. */
export type MessageKey = Paths<Messages>;

export type Vars = Record<string, string | number>;
export type TFunction = (key: MessageKey, vars?: Vars) => string;
