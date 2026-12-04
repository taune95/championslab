// Her endrer du navnet på workshopen og hvilke grupper deltakerne kan velge.
// Grupper som ikke finnes i listen, kan ikke velges ved innlogging.
// votesPerPerson er standard antall stemmer. Spørsmål kan ha eget antall i databasen (votes_per_person).
// requireName: true betyr at alle må oppgi navnet sitt ved innlogging.
// participants er navnene deltakerne kan trykke på. Står noen ikke på listen, kan de skrive navnet selv.
// Med bare én gruppe hoppes gruppevalget over.
// pairs brukes på spørsmål der deltakerne jobber i par. Hvert spørsmål settes til alene eller i par i vertspanelet.

export const WORKSHOP = {
  title: 'Workshop AI Champions Lab',
  subtitle: 'Velg et spørsmål og legg inn gruppens svar. Verten ser svarene fortløpende.',
  groups: ['Champions'],
  participants: ['Kaja', 'Ingrid', 'Perparim', 'Jonas', 'Iver', 'Steffen', 'Truls'],
  pairs: {
    'Par 1': ['Jonas', 'Steffen', 'Iver'],
    'Par 2': ['Ingrid', 'Truls'],
    'Par 3': ['Kaja', 'Perparim'],
  },
  votesPerPerson: 3,
  requireName: true,
};
