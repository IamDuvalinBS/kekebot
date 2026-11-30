import { card, usage, money } from '../../core/style.js'
import { pick, parseAmount } from '../../core/utils.js'
import { Game, User, takeCoins, addCoins } from '../../core/database.js'

const MIN_BET = 100
const TTL = 3 * 60_000 // si no juegas en 3 min, pierdes la apuesta
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
const SUITS = ['♠', '♥', '♦', '♣']
const HIT = ['pedir', 'hit', 'carta']
const STAND = ['plantar', 'plantarse', 'stand']

const draw = () => pick(RANKS) + pick(SUITS)
const show = hand => hand.join(' ')

function total(hand) {
  let sum = 0
  let aces = 0
  for (const c of hand) {
    const r = c.slice(0, -1)
    if (r === 'A') { aces++; sum += 11 }
    else if (['J', 'Q', 'K'].includes(r)) sum += 10
    else sum += Number(r)
  }
  while (sum > 21 && aces) { sum -= 10; aces-- }
  return sum
}

const RESULTS = {
  blackjack: { intro: '¡BLACKJACK!', outro: 'ERES UNA LEYENDA', mult: g => g.bet + Math.floor(g.bet * 1.5) },
  win: { intro: '¡Ganaste la mano!', outro: 'BUENA JUGADA', mult: g => g.bet * 2 },
  push: { intro: '¡Empate!', outro: 'NADIE GANA, NADIE PIERDE', mult: g => g.bet },
  lose: { intro: '¡La casa gana!', outro: 'LA PRÓXIMA SERÁ MEJOR', mult: () => 0 },
  bust: { intro: '¡Te pasaste de 21!', outro: 'LA PRÓXIMA SERÁ MEJOR', mult: () => 0 }
}

async function settle(sender, game, kind) {
  const r = RESULTS[kind]
  const payout = r.mult(game)
  const final = payout ? await addCoins(sender, payout) : await User.findOne({ jid: sender })
  await Game.deleteOne({ jid: sender })

  const profit = payout - game.bet
  const money_ =
    profit > 0 ? ['Ganaste', money(profit, '+'), '🪙'] :
    profit === 0 ? ['Devuelto', money(game.bet), '🪙'] :
    ['Perdiste', money(game.bet, '-'), '😿']

  return card({
    title: 'BLACKJACK',
    icon: '🃏',
    intro: r.intro,
    fields: [
      ['Tu mano', `${show(game.player)} (${total(game.player)})`, '🫵'],
      ['Dealer', `${show(game.dealer)} (${total(game.dealer)})`, '🎩'],
      money_,
      ['Balance', money(final.coins), '🪙']
    ],
    outro: r.outro
  })
}

function turnCard(game, p) {
  return card({
    title: 'BLACKJACK',
    icon: '🃏',
    intro: '¡Es tu turno!',
    fields: [
      ['Apuesta', money(game.bet), '🪙'],
      ['Tu mano', `${show(game.player)} (${total(game.player)})`, '🫵'],
      ['Dealer', `${game.dealer[0]} ?`, '🎩'],
      ['Opciones', `${p}bj pedir | ${p}bj plantar`, '👉']
    ],
    outro: '¡SUERTE!'
  })
}

async function stand(sender, game) {
  while (total(game.dealer) < 17) game.dealer.push(draw())
  const pt = total(game.player)
  const dt = total(game.dealer)
  return settle(sender, game, dt > 21 || pt > dt ? 'win' : pt === dt ? 'push' : 'lose')
}

export default {
  name: 'bj',
  aliases: ['blackjack'],
  description: 'Blackjack: apuesta y gana',
  async run({ args, user, sender, reply, usedPrefix: p }) {
    const sub = (args[0] || '').toLowerCase()
    let game = await Game.findOne({ jid: sender })

    // Partida abandonada = apuesta perdida
    if (game && game.expiresAt < new Date()) {
      await Game.deleteOne({ jid: sender })
      game = null
      if (HIT.includes(sub) || STAND.includes(sub)) {
        return reply(card({ title: 'BLACKJACK', icon: '🃏', intro: 'Tu partida expiró y perdiste la apuesta', outro: 'JUEGA OTRA VEZ' }))
      }
    }

    // ───── Pedir carta ─────
    if (HIT.includes(sub)) {
      if (!game) return reply(usage('BJ', `${p}bj <cantidad>`, `${p}bj 5000`))
      game.player.push(draw())
      const pt = total(game.player)
      if (pt > 21) return reply(await settle(sender, game, 'bust'))
      if (pt === 21) return reply(await stand(sender, game))
      game.expiresAt = new Date(Date.now() + TTL)
      await game.save()
      return reply(turnCard(game, p))
    }

    // ───── Plantarse ─────
    if (STAND.includes(sub)) {
      if (!game) return reply(usage('BJ', `${p}bj <cantidad>`, `${p}bj 5000`))
      return reply(await stand(sender, game))
    }

    // ───── Nueva partida ─────
    if (game) return reply(turnCard(game, p))

    const bet = parseAmount(args[0], user.coins)
    if (!args[0] || !Number.isFinite(bet) || bet < MIN_BET) {
      return reply(usage('BJ', `${p}bj <cantidad>`, `${p}bj 5000`))
    }
    if (!(await takeCoins(sender, bet))) {
      return reply(card({ title: 'BLACKJACK', icon: '🃏', intro: 'No te alcanza para esa apuesta', fields: [['Balance', money(user.coins), '🪙']] }))
    }

    const fresh = { bet, player: [draw(), draw()], dealer: [draw(), draw()] }
    if (total(fresh.player) === 21) {
      return reply(await settle(sender, fresh, total(fresh.dealer) === 21 ? 'push' : 'blackjack'))
    }

    game = await Game.create({ jid: sender, ...fresh, expiresAt: new Date(Date.now() + TTL) })
    await reply(turnCard(game, p))
  }
}
