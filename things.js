// Catálogo de cosas random para .rk — agrega o quita líneas libremente.
//   name  → nombre que aparece en el chat
//   query → qué buscar en Wikipedia para sacar la foto (se guarda en Mongo la 1ª vez)
//   image → (opcional) link directo propio; si existe, no se busca nada
export const THINGS = [
  { id: 'zapato', name: 'Zapato prehistórico', query: 'Zapato', emoji: '👟', rarity: 'comun' },
  { id: 'gato', name: 'Gato callejero', query: 'Gato', emoji: '🐈', rarity: 'comun' },
  { id: 'piedra', name: 'Piedra sospechosa', query: 'Roca', emoji: '🪨', rarity: 'comun' },
  { id: 'calcetin', name: 'Calcetín solitario', query: 'Calcetín', emoji: '🧦', rarity: 'comun' },
  { id: 'tostada', name: 'Tostada quemada', query: 'Tostada', emoji: '🍞', rarity: 'comun' },
  { id: 'patito', name: 'Patito de hule misterioso', query: 'Pato de goma', emoji: '🦆', rarity: 'comun' },
  { id: 'meme67', name: 'Meme 67', query: 'Meme de internet', emoji: '🗿', rarity: 'rara' },
  { id: 'pizza', name: 'Pizza espacial', query: 'Pizza', emoji: '🍕', rarity: 'rara' },
  { id: 'guitarra', name: 'Guitarra encantada', query: 'Guitarra', emoji: '🎸', rarity: 'rara' },
  { id: 'sombrero', name: 'Sombrero de mago', query: 'Sombrero de copa', emoji: '🎩', rarity: 'rara' },
  { id: 'dona', name: 'Dona gigante', query: 'Dónut', emoji: '🍩', rarity: 'rara' },
  { id: 'anillo', name: 'Anillo del destino', query: 'Anillo', emoji: '💍', rarity: 'epica' },
  { id: 'espada', name: 'Espada oxidada', query: 'Espada', emoji: '⚔️', rarity: 'epica' },
  { id: 'trofeo', name: 'Trofeo de oro', query: 'Trofeo', emoji: '🏆', rarity: 'epica' },
  { id: 'corona', name: 'Corona real', query: 'Corona (realeza)', emoji: '👑', rarity: 'legendaria' },
  { id: 'dragon', name: 'Dragón ancestral', query: 'Dragón', emoji: '🐉', rarity: 'legendaria' },
  { id: 'cohete', name: 'Cohete turbo', query: 'Cohete', emoji: '🚀', rarity: 'legendaria' },
  { id: 'kekito', name: 'Kekito', query: 'Gato doméstico', emoji: '🐱', rarity: 'dios' }, // pon aquí tu propia imagen con image: 'https://...'
  { id: 'aura', name: 'Aura Divina', query: 'Aureola', emoji: '✨', rarity: 'dios' }
]

export const findThing = id => THINGS.find(t => t.id === id)
