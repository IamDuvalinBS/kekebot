// Previas tipo "producto" (imagen grande + título + firma). Réplica de grupos/producto.js (kiss) y del envío del .menu de Maxi.
import crypto from 'node:crypto'
import { lib } from './baileys.js'
import { config } from './config.js'
import { botonesDelMenu, parametrosDelDesplegable, NODO_BIZ } from './buttons.js'

const JID_CANAL_FALSO = '120363000000000000@newsletter'

const envolver = interactiveMessage => ({
  viewOnceMessage: {
    message: {
      messageContextInfo: {
        deviceListMetadata: {},
        deviceListMetadataVersion: 2,
        messageSecret: crypto.randomBytes(32)
      },
      interactiveMessage
    }
  }
})

const cabeceraProducto = (media, titulo, descripcion, enlace = '') => ({
  title: titulo,
  hasMediaAttachment: true,
  productMessage: {
    product: {
      productImage: media.imageMessage,
      productId: String(Date.now()),
      title: titulo,
      description: descripcion,
      retailerId: titulo,
      url: enlace,
      productImageCount: 1
    },
    businessOwnerJid: '0@s.whatsapp.net'
  }
})

/**
 * Tarjeta del kiss: imagen grande arriba con título y texto debajo (sin botones).
 * Úsala para cualquier comando con imagen. Devuelve true si se envió.
 */
export async function enviarProducto(sock, jid, { imagen, titulo, descripcion = '', texto, footer = '', enlace = '', mentions = [], quoted }) {
  if (!lib.proto || !Buffer.isBuffer(imagen)) return false
  try {
    const media = await lib.prepareWAMessageMedia({ image: imagen }, { upload: sock.waUploadToServer })
    const armado = await lib.generateWAMessageFromContent(
      jid,
      envolver({
        body: { text: texto },
        footer: { text: footer },
        header: cabeceraProducto(media, titulo, descripcion, enlace),
        nativeFlowMessage: { buttons: [] },
        contextInfo: { mentionedJid: mentions }
      }),
      { userJid: sock.user?.id, quoted }
    )
    await sock.relayMessage(jid, armado.message, { messageId: armado.key.id })
    return true
  } catch (e) {
    console.log(`No se pudo enviar el mensaje tipo producto: ${e.stack || e.message}`)
    return false
  }
}

/**
 * Menú: la misma tarjeta + botones de redes en desplegable, reenviado desde "canal".
 * Devuelve true si se envió.
 */
export async function enviarMenuConBotones(sock, jid, { texto, foto, footer = '', mentions = [], quoted }) {
  const botones = botonesDelMenu()
  if (!lib.proto || !botones.length) return false
  try {
    const nombre = config.botName.toUpperCase()
    const titulo = `${nombre}\n${config.signature}`

    let header = { title: '', subtitle: '', hasMediaAttachment: false }
    if (Buffer.isBuffer(foto)) {
      const media = await lib.prepareWAMessageMedia({ image: foto }, { upload: sock.waUploadToServer })
      header = cabeceraProducto(media, titulo, config.signature)
      header.productMessage.product.retailerId = nombre
    }

    const armado = await lib.generateWAMessageFromContent(
      jid,
      envolver({
        body: { text: texto },
        footer: { text: footer },
        header,
        nativeFlowMessage: { buttons: botones, messageParamsJson: parametrosDelDesplegable(botones) },
        contextInfo: {
          mentionedJid: mentions,
          forwardingScore: 999,
          isForwarded: true,
          forwardedNewsletterMessageInfo: {
            newsletterJid: JID_CANAL_FALSO,
            newsletterName: config.channelName,
            serverMessageId: 100
          }
        }
      }),
      { userJid: sock.user?.id, quoted }
    )
    await sock.relayMessage(jid, armado.message, { messageId: armado.key.id, additionalNodes: [NODO_BIZ] })
    return true
  } catch (e) {
    console.log(`[menu] No se pudo enviar el desplegable: ${e.stack || e.message}`)
    return false
  }
}
