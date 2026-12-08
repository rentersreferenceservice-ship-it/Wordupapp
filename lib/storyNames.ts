// Story lessons pick their characters' names at random from this list, so
// stories don't all use the same few names AI writers default to.
const NAMES = [
  'Amara', 'Theo', 'Priya', 'Mateo', 'Keoni', 'Freya', 'Kwame', 'Rosa', 'Hiro', 'Esme', 'Jonah', 'Leilani', 'Omar', 'Greta',
  'Santiago', 'Nia', 'Felix', 'Ayesha', 'Dmitri', 'Ingrid', 'Kofi', 'Mei', 'Rafael', 'Saoirse', 'Tariq', 'Wren', 'Bodhi',
  'Camila', 'Desmond', 'Elif', 'Gideon', 'Hana', 'Idris', 'Jasmine', 'Kenji', 'Lucia', 'Malik', 'Noor', 'Oscar', 'Paloma',
  'Quentin', 'Rania', 'Soren', 'Talia', 'Umar', 'Valentina', 'Wesley', 'Ximena', 'Yusuf', 'Zara', 'Arjun', 'Beatrix', 'Cyrus',
  'Dalia', 'Emeka', 'Fiona', 'Gus', 'Haruka', 'Ivan', 'Juniper', 'Kai', 'Lola', 'Marcus', 'Nadia', 'Otis', 'Pilar', 'Ravi',
  'Sienna', 'Tomas', 'Uma', 'Vikram', 'Willa', 'Yara', 'Zeke', 'Aiko', 'Benji', 'Celeste', 'Diego', 'Eloise', 'Farid',
  'Gemma', 'Hector', 'Isla', 'Jamal', 'Kalani', 'Leo', 'Marisol', 'Niko', 'Olive', 'Pedro', 'Ruby', 'Sami', 'Tess', 'Ulysses',
  'Violet', 'Winston', 'Yuki', 'Zainab', 'Ada', 'Bashir', 'Clara', 'Dante', 'Eden', 'Fatima', 'George', 'Hazel', 'Ines',
  'Jasper', 'Kiri', 'Lars', 'Maeve', 'Nikhil', 'Odette', 'Pablo', 'Quinn', 'Remy', 'Sofia', 'Tobias', 'Ursula', 'Vera',
  'Walter', 'Xavier', 'Yasmin', 'Zion', 'Abel', 'Bianca', 'Caleb', 'Daphne', 'Ezra', 'Flora', 'Gabriel', 'Harriet', 'Imani',
  'Joaquin', 'Kira', 'Lionel', 'Matilda', 'Nolan', 'Ophelia', 'Percy', 'Rahul', 'Selma', 'Thabo', 'Una', 'Vivian', 'Wade',
  'Ayo', 'Bruno', 'Chiara', 'Dev', 'Elena', 'Fergus', 'Gwen', 'Hamid', 'Iris', 'Jude', 'Koa', 'Lena', 'Mina', 'Nils',
  'Orla', 'Pema', 'Roman', 'Sunny', 'Tavi', 'Uri', 'Viggo', 'Wanda', 'Yosef', 'Zola', 'Anouk', 'Bilal', 'Cosima', 'Dario',
  'Esperanza', 'Finnegan', 'Giulia', 'Hugo', 'Ilse', 'Jun', 'Kamala', 'Luca', 'Magnus', 'Nell', 'Ottilie', 'Rio', 'Sage',
  'Tamsin', 'Vida', 'Warren', 'Ziggy', 'Bea', 'Cormac', 'Delphine', 'Emil', 'Frida', 'Grover', 'Henrietta', 'Ike', 'Josie',
]
// Names AI writers overuse — never used.
export const OVERUSED_NAMES = ['Mara', 'Pip', 'Luna', 'Milo', 'Finn', 'Lily', 'Max', 'Elara', 'Lyra', 'Ollie', 'Benny', 'Sam', 'Tom', 'Ella', 'Zoe', 'Leo the Lion']

/** n different names, picked at random. */
export function pickNames(n: number): string[] {
  const pool = [...NAMES]
  const out: string[] = []
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0])
  return out
}
