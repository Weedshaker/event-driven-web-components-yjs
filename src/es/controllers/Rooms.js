// @ts-check

/* global HTMLElement */
/* global CustomEvent */
/* global self */

/**
 * Constructor options
 @typedef {{
  namespace?: string
 }} options
*/

/**
 * Rooms is a helper to keep all rooms object at storage and forwarding the proper events helping having an overview of all participants
 *
 * @export
 * @function Rooms
 * @param {CustomElementConstructor} [ChosenHTMLElement = HTMLElement]
 * @return {CustomElementConstructor | *}
 */
export const Rooms = (ChosenHTMLElement = HTMLElement) => class Rooms extends ChosenHTMLElement {
  /**
   * Creates an instance rooms. The constructor will be called for every custom element using this class when initially created.
   *
   * @param {options} [options = {namespace=undefined}]
   * @param {*} args
   */
  constructor (options = { namespace: undefined }, ...args) {
    super(...args)

    // set attribute namespace
    if (options.namespace) this.namespace = options.namespace
    else if (!this.namespace) this.namespace = 'yjs-'
    // @ts-ignore
    this.roomNamePrefix = self.Environment?.roomNamePrefix || 'chat-'

    // save room name and last focused timestamp to local storage
    // dispatch from self.Environment?.router that it also works on disconnect, since the storage controller is above the router
    this.visibilitychangeEventListener = event => this.saveRoom()
    this.chatUpdateEventListener = async event => {
      await event.detail.getAll()
      this.saveRoom()
    }

    // save room name to local storage
    this.providersUpdateEventListener = async event => {
      this.providersPromise = Promise.resolve(event.detail)
      this.dispatchEvent(new CustomEvent('storage-merge', {
        detail: {
          key: `${this.roomNamePrefix}rooms`,
          value: {
            [await (await this.roomPromise).room]: {
              locationHref: event.detail.locationHref
            }
          }
        },
        bubbles: true,
        cancelable: true,
        composed: true
      }))
    }

    this.getRoomsEventListener = async event => {
      if (event && event.detail && event.detail.resolve) return event.detail.resolve(await this.getRooms())
      this.dispatchEvent(new CustomEvent(`${this.namespace}rooms`, {
        detail: await this.getRooms(),
        bubbles: true,
        cancelable: true,
        composed: true
      }))
    }

    this.getSpecificRoomEventListener = async event => {
      const detail = {
        room: (await this.getRooms()).value[event.detail.roomName],
        isActiveRoom: await (await this.roomPromise).room === event.detail.roomName
      }
      if (event && event.detail && event.detail.resolve) return event.detail.resolve(detail)
      this.dispatchEvent(new CustomEvent(`${this.namespace}specific-room`, {
        detail,
        bubbles: true,
        cancelable: true,
        composed: true
      }))
    }

    this.getActiveRoomEventListener = async event => {
      if (event && event.detail && event.detail.resolve) return event.detail.resolve((await this.getRooms()).value[await (await this.roomPromise).room])
      this.dispatchEvent(new CustomEvent(`${this.namespace}active-room`, {
        detail: (await this.getRooms()).value[await (await this.roomPromise).room],
        bubbles: true,
        cancelable: true,
        composed: true
      }))
    }

    this.mergeUniqueActiveRoomEventListener = async event => {
      let resolve
      if (event.detail.resolve) {
        resolve = event.detail.resolve
        delete event.detail.resolve
      }
      this.dispatchEvent(new CustomEvent('storage-merge', {
        detail: {
          key: `${this.roomNamePrefix}rooms`,
          value: {
            [await (await this.roomPromise).room]: event.detail
          },
          uniqueArray: true,
          uniqueMap: true,
          resolve
        },
        bubbles: true,
        cancelable: true,
        composed: true
      }))
    }

    this.mergeActiveRoomEventListener = async event => {
      let resolve
      if (event.detail.resolve) {
        resolve = event.detail.resolve
        delete event.detail.resolve
      }
      this.dispatchEvent(new CustomEvent('storage-merge', {
        detail: {
          key: `${this.roomNamePrefix}rooms`,
          value: {
            [await (await this.roomPromise).room]: event.detail
          },
          resolve
        },
        bubbles: true,
        cancelable: true,
        composed: true
      }))
    }

    this.mergeRoomEventListener = async event => {
      this.dispatchEvent(new CustomEvent('storage-merge', {
        detail: {
          key: `${this.roomNamePrefix}rooms`,
          value: {
            [event.detail.key]: event.detail.value
          },
          resolve: event.detail.resolve
        },
        bubbles: true,
        cancelable: true,
        composed: true
      }))
    }

    this.deleteRoomEventListener = async event => {
      const rooms = await this.getRooms()
      if (event.detail.name) {
        if (rooms.value[event.detail.name]) {
          delete rooms.value[event.detail.name]
          self.indexedDB.deleteDatabase(event.detail.name)
        } else {
          // bug fix, it was possible to add rooms with double quotes " which escaped the attribute, see Line 481 (delete="${key.replace(/"/g, "'")}")
          // this fix can be removed after a while
          delete rooms.value[event.detail.name.replace(/'/g, '"')]
          self.indexedDB.deleteDatabase(event.detail.name.replace(/'/g, '"'))
        }
      } else if (event.detail.names?.length) {
        event.detail.names.forEach(name => {
          delete rooms.value[name]
          self.indexedDB.deleteDatabase(name)
        })
      }
      this.dispatchEvent(new CustomEvent('storage-set', {
        detail: {
          key: `${this.roomNamePrefix}rooms`,
          value: rooms.value,
          resolve: event.detail?.resolve
        },
        bubbles: true,
        cancelable: true,
        composed: true
      }))
      if (event.detail.name || event.detail.names?.length) {
        this.dispatchEvent(new CustomEvent(`${this.namespace}deleted-room`, {
          detail: {
            rooms: event.detail.name
              ? [event.detail.name]
              : event.detail.names.length
                ? event.detail.names
                : []
          },
          bubbles: true,
          cancelable: true,
          composed: true
        }))
      }
    }

    /** @type {(any)=>void} */
    this.providersResolve = map => map
    /** @type {Promise<import("../EventDrivenYjs.js").ProvidersUpdateEventDetail>} */
    this.providersPromise = new Promise(resolve => (this.providersResolve = resolve))

    /** @type {(any)=>void} */
    this.roomResolve = map => map
    /** @type {Promise<{ locationHref: string, room: Promise<string> & {done: boolean} }>} */
    this.roomPromise = new Promise(resolve => (this.roomResolve = resolve))
  }

  connectedCallback () {
    self.addEventListener('visibilitychange', this.visibilitychangeEventListener)
    this.globalEventTarget.addEventListener('yjs-chat-update', this.chatUpdateEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}providers-update`, this.providersUpdateEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}get-rooms`, this.getRoomsEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}get-specific-room`, this.getSpecificRoomEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}get-active-room`, this.getActiveRoomEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}merge-active-room`, this.mergeActiveRoomEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}merge-room`, this.mergeRoomEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}merge-unique-active-room`, this.mergeUniqueActiveRoomEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}delete-room`, this.deleteRoomEventListener)
    this.saveRoomRunning = false
    this.saveRoomQueued = false
    this.saveRoom()
    if (this.isConnected) this.connectedCallbackOnce()
  }

  connectedCallbackOnce () {
    this.dispatchEvent(new CustomEvent(`${this.namespace}get-providers`, {
      detail: {
        resolve: this.providersResolve
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
    this.dispatchEvent(new CustomEvent(`${this.namespace}get-room`, {
      detail: {
        resolve: this.roomResolve
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
    // @ts-ignore
    this.connectedCallbackOnce = () => {}
  }

  disconnectedCallback () {
    self.removeEventListener('visibilitychange', this.visibilitychangeEventListener)
    this.globalEventTarget.removeEventListener('yjs-chat-update', this.chatUpdateEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}providers-update`, this.providersUpdateEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}get-rooms`, this.getRoomsEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}get-specific-room`, this.getSpecificRoomEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}get-active-room`, this.getActiveRoomEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}merge-active-room`, this.mergeActiveRoomEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}merge-room`, this.mergeRoomEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}merge-unique-active-room`, this.mergeUniqueActiveRoomEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}delete-room`, this.deleteRoomEventListener)
  }

  getRooms () {
    return new Promise(resolve => this.dispatchEvent(new CustomEvent('storage-get', {
      detail: {
        key: `${this.roomNamePrefix}rooms`,
        resolve
      },
      bubbles: true,
      cancelable: true,
      composed: true
    })))
  }

  saveRoom () {
    // one save in flight, at most one queued: a burst of yjs-chat-update triggers 2 merges instead of one per update
    if (this.saveRoomRunning) return (this.saveRoomQueued = true)
    this.saveRoomRunning = true
    // save room name and last focused timestamp to local storage
    // dispatch from self.Environment?.router that it also works on disconnect, since the storage controller is above the router
    this.roomPromise.then(async ({ locationHref, room }) => {
      const providersObj = await this.providersPromise
      const roomValue = {
        entered: [Date.now()],
        enteredProviders: Array.from(providersObj.providers?.get('websocket') || []).reduce((acc, [url, provider]) => {
          try {
            if (providersObj.isProviderConnected(provider, url)) acc[new URL(url).hostname] = [Date.now()]
          } catch (error) {}
          return acc
        }, {}),
        messagesTimestamps: (await new Promise(resolve => this.dispatchEvent(new CustomEvent(`${this.namespace}get-timestamps-of-messages`, {
          detail: { resolve },
          bubbles: true,
          cancelable: true,
          composed: true
        })))).reverse()
      }
      // @ts-ignore
      if (!roomValue.enteredProviders || !Object.keys(roomValue.enteredProviders).length) delete roomValue.enteredProviders;
      const roomName = await room
      // @ts-ignore
      await new Promise(resolve => (self.Environment?.router || this).dispatchEvent(new CustomEvent('storage-merge', {
        detail: {
          key: `${this.roomNamePrefix}rooms`,
          value: {
            [roomName]: roomValue
          },
          concat: 'unshift',
          maxLength: 20,
          resolve
        },
        bubbles: true,
        cancelable: true,
        composed: true
      })))
    }).finally(() => {
      this.saveRoomRunning = false
      if (this.saveRoomQueued) {
        this.saveRoomQueued = false
        this.saveRoom()
      }
    })
  }

  get globalEventTarget () {
    // @ts-ignore
    return this._globalEventTarget || (this._globalEventTarget = self.Environment?.activeRoute || document.body)
  }
}
