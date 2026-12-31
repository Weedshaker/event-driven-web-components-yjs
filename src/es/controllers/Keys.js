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
 * @typedef {{
 *  key: import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').KEY,
 *  disabled: boolean,
 *  private: {
 *    name: string,
 *    origin: {
 *      room: string,
 *      publicKey?: import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').KEY,
 *      uid?: string | null,
 *      nickname?: string,
 *      timestamp: number,
 *      setTimeStamp?: number,
 *      self: boolean
 *    },
 *    shared?: {
 *      room: string,
 *      publicKey: import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').KEY,
 *      uid: string | null,
 *      nickname: string,
 *      timestamp: number
 *    }[],
 *    received?: {
 *      room: string,
 *      publicKey: import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').KEY,
 *      uid: string | null,
 *      nickname: string,
 *      timestamp: number
 *    }[],
 *    encrypted?: {
 *      room: string,
 *      timestamp: number
 *    }[],
 *    decrypted?: {
 *      room: string,
 *      uid?: string | null,
 *      nickname?: string,
 *      timestamp: number
 *    }[]
 *  },
 *  public: {name: string},
 * }} KEY_CONTAINER
 */

/**
 * @typedef {{
 *  keyEpochs: [string, string][],
 *  publicKeys: [string, string][], // TODO: not tested nor anywhere implemented yet
 * }} KEY_ACCEPTS
 */

/**
 * @typedef {KEY_CONTAINER[]} KEY_CONTAINERS
 */

/** @typedef {{ error: true, message: string, decrypted: import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').DECRYPTED, key: import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').KEY }} RECEIVE_KEY_PARSE_ERROR */

/** @typedef {{ error: true, message: string } & any} GENERAL_ERROR */

/**
 * Keys is a helper to keep all keys object at storage and forwarding the proper events helping having an overview of all participants
 *
 * @export
 * @function Keys
 * @param {CustomElementConstructor} [ChosenHTMLElement = HTMLElement]
 * @return {CustomElementConstructor | *}
 */
export const Keys = (ChosenHTMLElement = HTMLElement) => class Keys extends ChosenHTMLElement {
  /** @type {KEY_CONTAINERS | []} */
  #lastGetKeysContainers= []
  #decryptLogged = new Map()
  /**
   * Creates an instance keys. The constructor will be called for every custom element using this class when initially created.
   *
   * @param {options} [options = {namespace=undefined}]
   * @param {*} args
   */
  constructor (options = { namespace: undefined }, ...args) {
    super(...args)

    // keep track of key shared, received, encrypted and decrypted for each maximum 100
    this.maxLength = this.getAttribute('max-length') || 100
    this.encryptMaxLength = this.getAttribute('encrypt-max-length') || 20
    this.labelNoNickname = 'nickname not found!'
    // filter for unique objects by uid
    this.arrayUidFilterFunction = (element, index, array) => {
      const arrIndex = array.findIndex(arrElement => arrElement !== element && arrElement.uid === element.uid)
      if (arrIndex !== -1 && arrIndex < index) return false
      return true
    }
    // having a map in an array [[key, value], [key, value]] we filter for unique key
    this.arrayFilterKeyFunction = (element, index, array) => {
      const arrIndex = array.findIndex(arrElement => arrElement[0] === element[0])
      return arrIndex === -1 || arrIndex === index
    }
    // filter for unique objects by publicKey
    this.arrayPublicKeyFilterFunction = (element, index, array) => {
      const arrIndex = array.findIndex(arrElement => arrElement !== element && arrElement.publicKey === element.publicKey)
      if (arrIndex !== -1 && arrIndex < index) return false
      return true
    }
    // @ts-ignore
    this.roomNamePrefix = self.Environment?.roomNamePrefix || 'chat-'

    // set attribute namespace
    if (options.namespace) this.namespace = options.namespace
    else if (!this.namespace) this.namespace = 'yjs-'

    // setKeyCache array for keeping track of newly set keys, to avoid multiple entries, since async requests may let keys be added multiple times
    this.setKeyEpochCache = []

    this.getActiveRoomPublicKeyEventListener = async event => {
      const keys = await this.#getActiveRoomKeyPair(event.detail?.algorithm)
      // @ts-ignore
      return this.respond(event.detail?.resolve, event.detail?.dispatch, event.detail?.name || `${this.namespace}active-room-public-key`, keys.error ? keys : keys.publicKey)
    }
    this.getActiveRoomDefaultKeyEventListener = event => this.respond(event.detail?.resolve, event.detail?.dispatch, event.detail?.name || `${this.namespace}default-key`, this.#getActiveRoomDefaultKey())
    this.setActiveRoomDefaultKeyEventListener = event => this.respond(event.detail?.resolve, event.detail?.dispatch, event.detail?.name || `${this.namespace}default-key`, this.#setActiveRoomDefaultKey(event.detail.epoch))
    this.getKeyEventListener = event => this.respond(event.detail?.resolve, event.detail?.dispatch, event.detail?.name || `${this.namespace}key`, this.#getKey(event.detail.epoch))
    this.getKeysEventListener = event => this.respond(event.detail?.resolve, event.detail?.dispatch, event.detail?.name || `${this.namespace}keys`, this.#getKeys())
    this.setNewKeyEventListener = event => this.respond(event.detail?.resolve, event.detail?.dispatch, event.detail?.name || `${this.namespace}new-key`, this.#setNewKey(event.detail.setActiveRoomDefaultKey, event.detail.acceptAnyKey))
    this.setKeyEventListener = async event => {
      let keyContainer = event.detail.keyContainer
      try {
        if (typeof keyContainer === 'string') keyContainer = JSON.parse(keyContainer)
      } catch (error) {
        this.respond(event.detail?.resolve, event.detail?.dispatch, event.detail?.name || `${this.namespace}new-key`, {
          error: true,
          message: 'Invalid JSON added: ' + error,
          keyContainer
        })
        return console.warn('Invalid JSON added: ', { error, keyContainer })
      }
      if (!keyContainer?.key?.jsonWebKey) {
        this.respond(event.detail?.resolve, event.detail?.dispatch, event.detail?.name || `${this.namespace}new-key`, {
          error: true,
          message: 'Invalid key added',
          keyContainer
        })
        return console.warn('Invalid key added: ', keyContainer)
      }
      const cryptoKey = await new Promise(resolve => this.dispatchEvent(new CustomEvent('crypto-get-json-web-key-to-crypto-key', {
        detail: {
          resolve,
          jsonWebKey: keyContainer.key.jsonWebKey
        },
        bubbles: true,
        cancelable: true,
        composed: true
      })))
      if (cryptoKey.error) {
        this.respond(event.detail?.resolve, event.detail?.dispatch, event.detail?.name || `${this.namespace}new-key`, {
          error: true,
          message: 'Invalid key added',
          cryptoKey,
          keyContainer
        })
        return console.warn('Invalid key added: ', { cryptoKey, keyContainer })
      }
      const keyContainers = await this.#setKey(keyContainer, keyContainer.private?.origin?.publicKey || event.detail.publicKey, event.detail.setActiveRoomDefaultKey, event.detail.acceptAnyKey)
      // @ts-ignore
      this.respond(event.detail?.resolve, event.detail?.dispatch, event.detail?.name || `${this.namespace}new-key`, keyContainers.error
        ? {
            error: true,
            // @ts-ignore
            message: keyContainers.message,
            keyContainers
          }
        : {
            newKey: keyContainer,
            keyContainers
          })
    }
    this.setKeyDisabledEventListener = event => this.respond(event.detail?.resolve, event.detail?.dispatch, event.detail?.name || `${this.namespace}key-property-modified`, this.#setKeyProperty(event.detail.epoch, 'disabled', event.detail.propertyValue))
    this.setKeyPrivateNameEventListener = event => this.respond(event.detail?.resolve, event.detail?.dispatch, event.detail?.name || `${this.namespace}key-property-modified`, this.#setKeyProperty(event.detail.epoch, 'private.name', event.detail.propertyValue))
    this.setKeyPublicNameEventListener = async event => {
      // also adjust the private name, if it is still random
      if (event.detail.adjustRandomNames) {
        const keyContainer = await this.#getKey(event.detail.epoch)
        if (keyContainer?.private.name.includes(Keys.randomNamePrefix)) {
          const result = await this.#setKeyProperty(event.detail.epoch, 'private.name', event.detail.propertyValue)
          // @ts-ignore
          this.respond(undefined, undefined, `${this.namespace}key-property-modified`, result)
        }
      }
      this.respond(event.detail?.resolve, event.detail?.dispatch, event.detail?.name || `${this.namespace}key-property-modified`, this.#setKeyProperty(event.detail.epoch, 'public.name', event.detail.propertyValue))
    }
    this.deleteKeyEventListener = event => this.respond(event.detail?.resolve, event.detail?.dispatch, event.detail?.name || `${this.namespace}key-deleted`, this.#deleteKey(event.detail.epoch || event.detail.epochs))
    this.encryptEventListener = event => this.respond(event.detail?.resolve, event.detail?.dispatch, event.detail?.name || `${this.namespace}encrypted`, this.#encrypt(event.detail.text, Keys.getKeyContainer(event.detail.key), event.detail.iv))
    this.decryptEventListener = event => this.respond(event.detail?.resolve, event.detail?.dispatch, event.detail?.name || `${this.namespace}decrypted`, this.#decrypt(event.detail.encrypted, Keys.getKeyContainer(event.detail.key), event.detail.uid, event.detail.setActiveRoomDefaultKey))
    this.shareKeyEventListener = event => this.respond(event.detail?.resolve, event.detail?.dispatch, event.detail?.name || `${this.namespace}shared-key`, this.#shareKey(Keys.getKeyContainer(event.detail.key), event.detail.privateKey, event.detail.publicKey))
    this.receiveKeyEventListener = event => this.respond(event.detail?.resolve, event.detail?.dispatch, event.detail?.name || `${this.namespace}received-key`, this.#receiveKey(event.detail.encrypted, event.detail.privateKey, event.detail.publicKey, event.detail.setActiveRoomDefaultKey))
    this.acceptKeyFromEventListener = event => this.respond(event.detail?.resolve, event.detail?.dispatch, event.detail?.name || `${this.namespace}accepted-key-from`, this.#acceptKeyFrom(event.detail.command, event.detail.keyEpochs, event.detail.publicKeys))

    /** @type {(any)=>void} */
    this.roomResolve = map => map
    /** @type {Promise<{ locationHref: string, room: Promise<string> & {done: boolean} }>} */
    this.roomPromise = new Promise(resolve => (this.roomResolve = resolve))
  }

  connectedCallback () {
    this.inform = true
    // ether inform on next #getKeys or after this timeout
    setTimeout(() => {
      if (this.inform) this.#getKeys()
    }, 2000)
    this.setKeyEpochCache = [] // must be cleared, since this is only used to avoid async issues but misses keys which are deleted or added when disconnected and other room does keys stuff
    this.globalEventTarget.addEventListener(`${this.namespace}get-active-room-public-key`, this.getActiveRoomPublicKeyEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}get-active-room-default-key`, this.getActiveRoomDefaultKeyEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}set-active-room-default-key`, this.setActiveRoomDefaultKeyEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}get-key`, this.getKeyEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}get-keys`, this.getKeysEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}set-new-key`, this.setNewKeyEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}set-key`, this.setKeyEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}set-key-disabled`, this.setKeyDisabledEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}set-key-private-name`, this.setKeyPrivateNameEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}set-key-public-name`, this.setKeyPublicNameEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}delete-key`, this.deleteKeyEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}encrypt`, this.encryptEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}decrypt`, this.decryptEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}share-key`, this.shareKeyEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}receive-key`, this.receiveKeyEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}accept-key-from`, this.acceptKeyFromEventListener)
    if (this.isConnected) this.connectedCallbackOnce()
  }

  connectedCallbackOnce () {
    this.dispatchEvent(new CustomEvent('yjs-get-room', {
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
    this.globalEventTarget.removeEventListener(`${this.namespace}get-active-room-public-key`, this.getActiveRoomPublicKeyEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}get-active-room-default-key`, this.getActiveRoomDefaultKeyEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}set-active-room-default-key`, this.setActiveRoomDefaultKeyEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}get-key`, this.getKeyEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}get-keys`, this.getKeysEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}set-new-key`, this.setNewKeyEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}set-key`, this.setKeyEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}set-key-disabled`, this.setKeyDisabledEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}set-key-private-name`, this.setKeyPrivateNameEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}set-key-public-name`, this.setKeyPublicNameEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}delete-key`, this.deleteKeyEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}encrypt`, this.encryptEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}decrypt`, this.decryptEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}share-key`, this.shareKeyEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}receive-key`, this.receiveKeyEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}accept-key-from`, this.acceptKeyFromEventListener)
  }

  /**
   * @async
   * @param {any} resolve
   * @param {boolean|undefined} dispatch
   * @param {string|undefined} name
   * @param {any} detail
   * @return {Promise<any | false>}
   */
  async respond (resolve, dispatch, name, detail) {
    if (typeof resolve === 'function') {
      if (dispatch) {
        resolve(detail)
      } else {
        return resolve(detail)
      }
    }
    if (typeof name === 'string') {
      this.dispatchEvent(new CustomEvent(name, {
        detail: await detail,
        bubbles: true,
        cancelable: true,
        composed: true
      }))
      return detail
    }
    return false
  }

  /**
   * getActiveRoomKeyPair
   * each room holds an async key pair in the storage, which is also on the self.user object and gets generated, in case it does not yet exist
   *
   * @async
   * @param {any} [algorithm=undefined]
   * @returns {Promise<import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').KEY_PAIR | GENERAL_ERROR>}
   */
  async #getActiveRoomKeyPair (algorithm) {
    const activeRoom = await new Promise(resolve => this.dispatchEvent(new CustomEvent(`${this.namespace}get-active-room`, {
      detail: {
        resolve
      },
      bubbles: true,
      cancelable: true,
      composed: true
    })))
    const key = algorithm?.namedCurve === 'P-256'
      ? 'keyPair'
      : `keyPair${algorithm?.namedCurve ? algorithm.namedCurve.replace('P-', '') : ''}`
    if (activeRoom?.[key]?.privateKey?.jsonWebKey && activeRoom?.[key]?.publicKey?.jsonWebKey) return activeRoom[key]
    /** @type {import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').KEY_PAIR} */
    const keyPair = await new Promise(resolve => this.dispatchEvent(new CustomEvent('crypto-generate-key', {
      detail: {
        resolve,
        algorithm,
        synchronous: false,
        jsonWebKey: true
      },
      bubbles: true,
      cancelable: true,
      composed: true
    })))
    // @ts-ignore
    if (keyPair.error) return keyPair
    this.dispatchEvent(new CustomEvent(`${this.namespace}merge-active-room`, {
      detail: { [key]: keyPair },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
    return keyPair
  }

  /**
   * getActiveRoomDefaultKey
   * each room can hold a default key, with which every message gets encrypted
   *
   * @async
   * @returns {Promise<KEY_CONTAINER|undefined|''>}
   */
  async #getActiveRoomDefaultKey () {
    const activeRoom = await new Promise(resolve => this.dispatchEvent(new CustomEvent(`${this.namespace}get-active-room`, {
      detail: {
        resolve
      },
      bubbles: true,
      cancelable: true,
      composed: true
    })))
    return activeRoom?.defaultKey === '' ? '' : this.#getKey(activeRoom?.defaultKey)
  }

  /**
   * setActiveRoomDefaultKey
   * each room can hold a default key, with which every message gets encrypted
   *
   * @async
   * @param {string} epoch
   * @returns {Promise<KEY_CONTAINER|undefined>}
   */
  async #setActiveRoomDefaultKey (epoch) {
    const keyContainer = await this.#getKey(epoch)
    if (keyContainer || epoch === '') {
      await new Promise(resolve => this.dispatchEvent(new CustomEvent(`${this.namespace}merge-active-room`, {
        detail: {
          defaultKey: epoch,
          resolve
        },
        bubbles: true,
        cancelable: true,
        composed: true
      })))
    }
    return keyContainer
  }

  /**
   * setKey
   * to the storage [chat-keys]
   * a key can only be set once with the same epoch
   *
   * @async
   * @param {KEY_CONTAINER} keyContainer
   * @param {import("../../event-driven-web-components-prototypes/src/controllers/Crypto.js").KEY | null} publicKey
   * @param {boolean} [setActiveRoomDefaultKey=false]
   * @param {boolean} [acceptAnyKey=false]
   * @returns {Promise<KEY_CONTAINERS|import("../../event-driven-web-components-prototypes/src/controllers/Crypto.js").JSON_WEB_KEY_TO_CRYPTOKEY_ERROR>}
   */
  async #setKey (keyContainer, publicKey = null, setActiveRoomDefaultKey = false, acceptAnyKey = false) {
    // @ts-ignore
    if (typeof keyContainer?.key?.epoch !== 'string' || !/^[\w{}":,-]+$/.test(keyContainer.key.epoch)) return {error: true, message: 'Invalid key epoch', jsonWebKey: keyContainer?.key?.jsonWebKey}
    if (!acceptAnyKey) {
      let { value: keysAccept } = await new Promise(resolve => this.dispatchEvent(new CustomEvent('storage-get', {
        detail: {
          key: `${this.roomNamePrefix}keys-accept-from`,
          resolve
        },
        bubbles: true,
        cancelable: true,
        composed: true
      })))
      /** @type {KEY_ACCEPTS} */
      keysAccept = {
        keyEpochs: [],
        publicKeys: [],
        ...keysAccept
      }
      // @ts-ignore
      if (!keysAccept.keyEpochs.some(keyEpoch => keyEpoch[0] === keyContainer?.key?.epoch) && (!publicKey || !keysAccept.publicKeys.some(acceptPublicKey => acceptPublicKey[0] === JSON.stringify(publicKey)))) return {error: true, message: `KeyEpoch or publicKey is not listed at ${this.roomNamePrefix}keys-accept-from`, jsonWebKey: keyContainer?.key?.jsonWebKey}
      const keyEpochsMap = new Map(keysAccept.keyEpochs)
      const publicKeysMap = new Map(keysAccept.publicKeys)
      const sample = keyEpochsMap.get(keyContainer?.key?.epoch) || publicKeysMap.get(publicKey)
      if (sample) {
        let encrypted = null
        try {
          encrypted = JSON.parse(sample)
        } catch (error) {}
        // @ts-ignore
        if (encrypted && (await this.#decrypt(encrypted, keyContainer, undefined, false)).decrypted?.error) return {error: true, message: 'Key does not decrypt the requested message!', jsonWebKey: keyContainer?.key?.jsonWebKey}
      }
    }
    let allKeyContainers
    if ((allKeyContainers = await this.#getKeys()).some(allKeyContainer => allKeyContainer.key.epoch === keyContainer.key.epoch) || this.setKeyEpochCache.includes(keyContainer.key.epoch)) return allKeyContainers
    this.setKeyEpochCache.push(keyContainer.key.epoch)
    if (keyContainer.disabled === undefined) keyContainer.disabled = false
    // @ts-ignore
    if (!keyContainer.public) keyContainer.public = {}
    if (!keyContainer.public.name) keyContainer.public.name = Keys.randomName
    // @ts-ignore
    if (!keyContainer.private) keyContainer.private = {}
    if (!keyContainer.private.name) keyContainer.private.name = keyContainer.public.name
    // @ts-ignore
    if (!keyContainer.private.origin) keyContainer.private.origin = {}
    keyContainer.private.origin.setTimeStamp = Date.now()
    if (!keyContainer.private.origin.timestamp) keyContainer.private.origin.timestamp = keyContainer.private.origin.setTimeStamp
    if (keyContainer.private.origin.self === undefined) keyContainer.private.origin.self = false
    // when foreign received key check the validity of the jsonWebKey by converting it to a cryptoKey object
    if (publicKey) {
      const cryptoKey = await new Promise(resolve => this.dispatchEvent(new CustomEvent('crypto-get-json-web-key-to-crypto-key', {
        detail: {
          resolve,
          jsonWebKey: keyContainer.key.jsonWebKey
        },
        bubbles: true,
        cancelable: true,
        composed: true
      })))
      if (cryptoKey.error) return cryptoKey
      if (!keyContainer.private.origin.publicKey) {
        keyContainer.private.origin.publicKey = publicKey
        const user = (await new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-get-user', {
          detail: {
            resolve,
            publicKey
          },
          bubbles: true,
          cancelable: true,
          composed: true
        })))).user
        keyContainer.private.origin.uid = user?.uid || null
        keyContainer.private.origin.nickname = user?.nickname || this.labelNoNickname
      }
    }
    if (!keyContainer.private.origin.room) keyContainer.private.origin.room = await (await this.roomPromise).room
    return new Promise(resolve => this.dispatchEvent(new CustomEvent('storage-merge', {
      detail: {
        key: `${this.roomNamePrefix}keys`,
        value: [keyContainer],
        resolve
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))).then(async data => {
      if (setActiveRoomDefaultKey) await new Promise(resolve => this.setActiveRoomDefaultKeyEventListener({ detail: { epoch: keyContainer.key.epoch, resolve, dispatch: true } }))
      return Array.isArray(data.value)
        ? data.value
        : []
    })
  }

  /**
   * setNewKey
   * to the storage [chat-keys]
   *
   * @async
   * @param {boolean} setActiveRoomDefaultKey
   * @param {boolean}  [acceptAnyKey=true]
   * @returns {Promise<{keyContainers: KEY_CONTAINERS, newKey: KEY_CONTAINER} | GENERAL_ERROR>}
   */
  async #setNewKey (setActiveRoomDefaultKey, acceptAnyKey = true) {
    const newKey = await this.#_getNewKey()
    if (newKey.error) return newKey
    const keyContainers = await this.#setKey(newKey, undefined, setActiveRoomDefaultKey, acceptAnyKey)
    // @ts-ignore
    if (keyContainers.error) return keyContainers
    return {
      newKey,
      keyContainers
    }
  }

  /**
   * getKeys
   * from the storage [chat-keys]
   *
   * @async
   * @returns {Promise<KEY_CONTAINERS>}
   */
  #getKeys () {
    return new Promise(resolve => this.dispatchEvent(new CustomEvent('storage-get', {
      detail: {
        key: `${this.roomNamePrefix}keys`,
        resolve
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))).then(data => {
      const allKeyContainers = Array.isArray(data.value)
        ? data.value
        : []
      // inform about changed keys since disconnected
      if (this.inform && this.#lastGetKeysContainers.length) {
        const lastGetKeysContainers = this.#lastGetKeysContainers
        this.inform = false // only inform once after connectedCallback
        // check for deleted keyContainers
        lastGetKeysContainers.forEach(lastKeyContainer => {
          // keyContainer got deleted
          if (!allKeyContainers.some(keyContainer => lastKeyContainer.key.epoch === keyContainer.key.epoch)) this.respond(undefined, undefined, `${this.namespace}key-deleted`, {epoch: lastKeyContainer.key.epoch, deleted: [lastKeyContainer], keyContainers: allKeyContainers})
        })
        // check for added keyContainers
        allKeyContainers.forEach(keyContainer => {
          // keyContainer got added
          if (!lastGetKeysContainers.some(lastKeyContainer => lastKeyContainer.key.epoch === keyContainer.key.epoch)) this.respond(undefined, undefined, `${this.namespace}new-key`, {newKey: keyContainer, keyContainers: allKeyContainers})
        })
      }
      return (this.#lastGetKeysContainers = allKeyContainers)
    })
  }

  /**
   * getKey
   * from the storage [chat-keys][?]
   *
   * @async
   * @param {string} epoch
   * @param {KEY_CONTAINERS} [keyContainers=undefined]
   * @returns {Promise<KEY_CONTAINER|undefined>}
   */
  async #getKey (epoch, keyContainers) {
    return (keyContainers || await this.#getKeys()).find(keyContainer => keyContainer.key.epoch === epoch)
  }

  /**
   * getNewKey
   *
   * @async
   * @returns {Promise<KEY_CONTAINER | GENERAL_ERROR>}
   */
  async #_getNewKey () {
    const randomName = Keys.randomName
    const key = await new Promise(resolve => this.dispatchEvent(new CustomEvent('crypto-generate-key', {
      detail: {
        resolve,
        synchronous: true,
        jsonWebKey: true
      },
      bubbles: true,
      cancelable: true,
      composed: true
    })))
    if (key.error) return key
    return {
      key,
      disabled: false,
      private: {
        name: randomName,
        origin: {
          room: await (await this.roomPromise).room,
          timestamp: Date.now(),
          self: true
        }
      },
      public: { name: randomName }
    }
  }

  /**
   * setKeyProperty
   * at the storage [chat-keys][?]
   *
   * @async
   * @prop {string} epoch
   * @prop {string} propNames
   * @prop {string|any} value
   * @prop {any} storageDeepMergeDetail
   * @returns {Promise<false|{epoch: string, modified: {propNames: string, value: string, keyContainer: KEY_CONTAINER}, keyContainers: KEY_CONTAINERS}>}
   */
  async #setKeyProperty (epoch, propNames, value, storageDeepMergeDetail = {}) {
    const keyContainers = await this.#getKeys()
    /** @type {KEY_CONTAINER|any} */
    const keyContainer = await this.#getKey(epoch, keyContainers)
    if (!keyContainer) return false
    // set value to the keyContainer
    value = propNames.split('.').reduceRight((acc, propName) => {
      return {
        [propName]: acc
      }
    }, value)
    const newKeyContainer = (await new Promise(resolve => this.dispatchEvent(new CustomEvent('storage-deep-merge', {
      detail: {
        ...storageDeepMergeDetail,
        target: keyContainer,
        source: value,
        resolve
      },
      bubbles: true,
      cancelable: true,
      composed: true
    })))).value
    keyContainers.splice(keyContainers.indexOf(keyContainer), 1, newKeyContainer)
    return {
      epoch,
      modified: {
        propNames,
        value,
        keyContainer: newKeyContainer
      },
      keyContainers: await new Promise(resolve => this.dispatchEvent(new CustomEvent('storage-set', {
        detail: {
          key: `${this.roomNamePrefix}keys`,
          value: keyContainers,
          resolve
        },
        bubbles: true,
        cancelable: true,
        composed: true
      }))).then(data => Array.isArray(data.value)
        ? data.value
        : []
      )
    }
  }

  /**
   * deleteKey
   * at the storage [chat-keys][?]
   *
   * @async
   * @param {string|string[]} epoch
   * @returns {Promise<{epoch: string|string[], deleted: KEY_CONTAINER[], keyContainers: KEY_CONTAINERS}>}
   */
  async #deleteKey (epoch) {
    const keyContainers = await this.#getKeys()
    const deleted = []
    const deleteFunc = epoch => {
      const keyIndex = keyContainers.findIndex(key => key.key.epoch === epoch)
      if (keyIndex === -1) return false
      deleted.push(keyContainers.splice(keyIndex, 1)[0])
      let setKeyCacheIndex
      if ((setKeyCacheIndex = this.setKeyEpochCache.indexOf(epoch)) !== -1) this.setKeyEpochCache.splice(setKeyCacheIndex, 1)
    }
    if (Array.isArray(epoch)) {
      epoch.forEach(epoch => deleteFunc(epoch))
    } else {
      deleteFunc(epoch)
    }
    return {
      epoch,
      deleted,
      keyContainers: await new Promise(resolve => this.dispatchEvent(new CustomEvent('storage-set', {
        detail: {
          key: `${this.roomNamePrefix}keys`,
          value: keyContainers,
          resolve
        },
        bubbles: true,
        cancelable: true,
        composed: true
      }))).then(data => Array.isArray(data.value)
        ? data.value
        : [])
    }
  }

  /**
   * encrypt text
   *
   * @async
   * @prop {string} text
   * @prop {KEY_CONTAINER} keyContainer
   * @param {Uint8Array} [iv=undefined]
   * @prop {boolean} [setKeyProperty=true]
   * @returns {Promise<{keyContainers: import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').JSON_WEB_KEY_TO_CRYPTOKEY_ERROR | KEY_CONTAINERS | null, encrypted: import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').ENCRYPTED | import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').ENCRYPTED_ERROR | import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').JSON_WEB_KEY_TO_CRYPTOKEY_ERROR}>}
   */
  async #encrypt (text, keyContainer, iv, setKeyProperty = true) {
    let setKeyPropertyResult = null
    if (setKeyProperty) {
      setKeyPropertyResult = await this.#setKeyProperty(keyContainer.key.epoch, 'private.encrypted', [{
        room: await (await this.roomPromise).room,
        timestamp: Date.now()
      }], {
        concat: 'unshift',
        maxLength: this.encryptMaxLength
      })
    }
    const encrypted = await new Promise(resolve => this.dispatchEvent(new CustomEvent('crypto-encrypt', {
      detail: {
        resolve,
        text,
        key: keyContainer.key,
        jsonWebKey: true,
        iv
      },
      bubbles: true,
      cancelable: true,
      composed: true
    })))
    return {
      encrypted,
      keyContainers: setKeyPropertyResult ? setKeyPropertyResult.keyContainers : null
    }
  }

  /**
   * decrypt text
   *
   * @async
   * @prop {import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').encrypted} encrypted
   * @prop {KEY_CONTAINER} keyContainer
   * @prop {string} [uid=null]
   * @prop {boolean} [setKeyProperty=true]
   * @param {boolean} [setActiveRoomDefaultKey=true]
   * @returns {Promise<{keyContainers: import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').JSON_WEB_KEY_TO_CRYPTOKEY_ERROR | KEY_CONTAINERS | null, decrypted: import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').DECRYPTED | import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').DECRYPTED_ERROR | import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').JSON_WEB_KEY_TO_CRYPTOKEY_ERROR}>}
   */
  async #decrypt (encrypted, keyContainer, uid = null, setKeyProperty = true, setActiveRoomDefaultKey = true) {
    let setKeyPropertyResult = null
    // throttle for this info, it is not super valuable, more an information on key, thats also why a maxLength of decryptions we track
    if (setKeyProperty) {
      const logKey = `${keyContainer.key.epoch}|${uid}|${await (await this.roomPromise).room}`
      if (Date.now() - (this.#decryptLogged.get(logKey) || 0) < 60000) setKeyProperty = false
      else this.#decryptLogged.set(logKey, Date.now())
    }
    if (setKeyProperty) {
      setKeyPropertyResult = await this.#setKeyProperty(keyContainer.key.epoch, 'private.decrypted', [{
        uid,
        nickname: uid
          ? (await new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-get-user', {
              detail: {
                resolve,
                uid
              },
              bubbles: true,
              cancelable: true,
              composed: true
            })))).user?.nickname || this.labelNoNickname
          : this.labelNoNickname,
        room: await (await this.roomPromise).room,
        timestamp: Date.now()
      }], {
        concat: 'unshift',
        maxLength: this.maxLength,
        arrayFilter: this.arrayUidFilterFunction
      })
    }
    const decrypted = await new Promise(resolve => this.dispatchEvent(new CustomEvent('crypto-decrypt', {
      detail: {
        resolve,
        encrypted,
        key: keyContainer.key,
        jsonWebKey: true
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))).then(async decrypted => {
      if (setActiveRoomDefaultKey && await new Promise(resolve => this.getActiveRoomDefaultKeyEventListener({ detail: { resolve } })) === undefined) await new Promise(resolve => this.setActiveRoomDefaultKeyEventListener({ detail: { epoch: keyContainer.key.epoch, resolve, dispatch: true } }))
      return decrypted
    })
    return {
      decrypted,
      keyContainers: setKeyPropertyResult ? setKeyPropertyResult.keyContainers : null
    }
  }

  /**
   * Share a key with someone
   * Step1: Derive key with foreign publicKey and own privateKey
   * Step2: Encrypt the key to share "shareKey" with the derived key
   *
   * @async
   * @param {KEY_CONTAINER} shareKeyContainer
   * @param {import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').KEY} privateKey
   * @param {import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').KEY} publicKey
   * @returns {Promise<{keyContainers: KEY_CONTAINERS | null, encrypted: import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').ENCRYPTED} | import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').JSON_WEB_KEY_TO_CRYPTOKEY_ERROR | import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').ENCRYPTED_ERROR | import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').JSON_WEB_KEY_TO_CRYPTOKEY_ERROR | import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').DERIVE_ERROR | GENERAL_ERROR>}
   */
  async #shareKey (shareKeyContainer, privateKey, publicKey) {
    let algorithm = publicKey.cryptoKey.algorithm
    if (!algorithm) {
      const publicCryptoKey = await new Promise(resolve => this.dispatchEvent(new CustomEvent('crypto-get-json-web-key-to-crypto-key', {
        detail: {
          resolve,
          jsonWebKey: publicKey.jsonWebKey
        },
        bubbles: true,
        cancelable: true,
        composed: true
      })))
      if (!publicCryptoKey.error) algorithm = publicCryptoKey.algorithm
    }
    const derivedKey = await new Promise(async resolve => this.dispatchEvent(new CustomEvent('crypto-derive-key', { // eslint-disable-line
      detail: {
        resolve,
        privateKey: privateKey || (await this.#getActiveRoomKeyPair(algorithm)).privateKey,
        publicKey,
        jsonWebKey: true
      },
      bubbles: true,
      cancelable: true,
      composed: true
    })))
    if (derivedKey.error) return derivedKey
    const user = (await new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-get-user', {
      detail: {
        resolve,
        publicKey
      },
      bubbles: true,
      cancelable: true,
      composed: true
    })))).user
    const setKeyPropertyResult = await this.#setKeyProperty(shareKeyContainer.key.epoch, 'private.shared', [{
      publicKey,
      uid: user?.uid || null,
      nickname: user?.nickname || this.labelNoNickname,
      room: await (await this.roomPromise).room,
      timestamp: Date.now()
    }], {
      concat: 'unshift',
      maxLength: this.maxLength,
      arrayFilter: this.arrayPublicKeyFilterFunction
    })
    const keyContainers = setKeyPropertyResult ? setKeyPropertyResult.keyContainers : null
    const clone = structuredClone(shareKeyContainer)
    // @ts-ignore
    if (clone.private) delete clone.private
    clone.disabled = false
    const encrypted = (await this.#encrypt(JSON.stringify(clone), Keys.getKeyContainer(derivedKey), undefined, false)).encrypted
    // @ts-ignore
    if (encrypted.error) return encrypted
    return {
      encrypted,
      keyContainers
    }
  }

  /**
   * Receive a key from someone
   * Step1: Derive key with foreign publicKey and own privateKey
   * Step2: Decrypt the key to share "shareKey" with the derived key
   *
   * @async
   * @param {import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').ENCRYPTED} encrypted
   * @param {import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').KEY} privateKey
   * @param {import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').KEY} publicKey
   * @param {boolean} setActiveRoomDefaultKey
   * @param {boolean} [acceptAnyKey=false]
   * @returns {Promise<{keyContainers: KEY_CONTAINERS | null, decrypted: KEY_CONTAINER} | import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').JSON_WEB_KEY_TO_CRYPTOKEY_ERROR | RECEIVE_KEY_PARSE_ERROR | import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').DECRYPTED_ERROR | import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').JSON_WEB_KEY_TO_CRYPTOKEY_ERROR | import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').DERIVE_ERROR | GENERAL_ERROR>}
   */
  async #receiveKey (encrypted, privateKey, publicKey, setActiveRoomDefaultKey, acceptAnyKey = false) {
    let algorithm = publicKey.cryptoKey.algorithm
    if (!algorithm) {
      const publicCryptoKey = await new Promise(resolve => this.dispatchEvent(new CustomEvent('crypto-get-json-web-key-to-crypto-key', {
        detail: {
          resolve,
          jsonWebKey: publicKey.jsonWebKey
        },
        bubbles: true,
        cancelable: true,
        composed: true
      })))
      if (!publicCryptoKey.error) algorithm = publicCryptoKey.algorithm
    }
    const derivedKey = await new Promise(async resolve => this.dispatchEvent(new CustomEvent('crypto-derive-key', { // eslint-disable-line
      detail: {
        resolve,
        privateKey: privateKey || (await this.#getActiveRoomKeyPair(algorithm)).privateKey,
        publicKey,
        jsonWebKey: true
      },
      bubbles: true,
      cancelable: true,
      composed: true
    })))
    if (derivedKey.error) return derivedKey
    /** @type {import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').DECRYPTED} */
    // @ts-ignore
    const decrypted = (await this.#decrypt(encrypted, Keys.getKeyContainer(derivedKey), undefined, false)).decrypted
    // @ts-ignore
    if (decrypted.error) return { ...decrypted, decryptionError: true }
    let decryptedKeyContainer
    try {
      // @ts-ignore
      decryptedKeyContainer = JSON.parse(decrypted.text)
    } catch (error) {
      return {
        error: true,
        message: `Error decrypted message could not be JSON parsed: ${error}`
      }
    }
    const keyContainers = await this.#setKey(decryptedKeyContainer, publicKey, setActiveRoomDefaultKey, acceptAnyKey)
    // @ts-ignore
    if (keyContainers.error) return keyContainers
    // answer with the stored container: decryptedKeyContainer is the wire clone without private, #setKey only completes it when it stores it (not on its early return for a known epoch)
    // @ts-ignore
    const storedKeyContainer = await this.#getKey(decryptedKeyContainer.key.epoch, keyContainers)
    // not stored yet: a parallel receive of the same key is still setting it and answers itself
    if (!storedKeyContainer) return { error: true, message: 'Key is already being set' }
    const user = (await new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-get-user', {
      detail: {
        resolve,
        publicKey
      },
      bubbles: true,
      cancelable: true,
      composed: true
    })))).user
    this.#setKeyProperty(decryptedKeyContainer.key.epoch, 'private.received', [{
      publicKey,
      uid: user?.uid || null,
      nickname: user?.nickname || this.labelNoNickname,
      room: await (await this.roomPromise).room,
      timestamp: Date.now()
    }], {
      concat: 'unshift',
      maxLength: this.maxLength,
      arrayFilter: this.arrayPublicKeyFilterFunction
    })
    return {
      decrypted: storedKeyContainer,
      keyContainers
    }
  }

  /**
   * set localStorage for keyEpochs and/or origin publicKeys, which are accepted when there is #setKey acceptAnyKey=false
   * this is a keyEpochs and publicKeys whitelisting
   *
   * @async
   * @param {'set'|'remove'} command
   * @param {[string, string][]} keyEpochs
   * @param {[string, string][]} publicKeys
   * @returns {Promise<boolean>}
   */
  async #acceptKeyFrom (command = 'set', keyEpochs = [], publicKeys = []) {
    if (!keyEpochs.length && !publicKeys.length) return false
    if (command === 'set') {
      return !(await new Promise(resolve => this.dispatchEvent(new CustomEvent('storage-merge', {
        detail: {
          key: `${this.roomNamePrefix}keys-accept-from`,
          /** @type {KEY_ACCEPTS} */
          value: {
            keyEpochs,
            publicKeys
          },
          arrayFilter: this.arrayFilterKeyFunction,
          resolve
        },
        bubbles: true,
        cancelable: true,
        composed: true
      })))).error
    } else if (command === 'remove') {
      let { value: keysAccept } = await new Promise(resolve => this.dispatchEvent(new CustomEvent('storage-get', {
        detail: {
          key: `${this.roomNamePrefix}keys-accept-from`,
          resolve
        },
        bubbles: true,
        cancelable: true,
        composed: true
      })))
      /** @type {KEY_ACCEPTS} */
      keysAccept = {
        keyEpochs: [],
        publicKeys: [],
        ...keysAccept
      }
      keyEpochs.forEach(keyEpoch => {
        let keyEpochIndex
        if ((keyEpochIndex = keysAccept.keyEpochs.findIndex(acceptKeyEpoch => acceptKeyEpoch[0] === keyEpoch[0])) !== -1) keysAccept.keyEpochs.splice(keyEpochIndex, 1)
      })
      publicKeys.forEach(publicKey => {
        let publicKeyIndex
        if ((publicKeyIndex = keysAccept.publicKeys.findIndex(acceptPublicKey => acceptPublicKey[0] === publicKey[0])) !== -1) keysAccept.publicKeys.splice(publicKeyIndex, 1)
      })
      return !(await new Promise(resolve => this.dispatchEvent(new CustomEvent('storage-set', {
        detail: {
          key: `${this.roomNamePrefix}keys-accept-from`,
          value: keysAccept,
          resolve
        },
        bubbles: true,
        cancelable: true,
        composed: true
      })))).error
    }
    return false
  }

  /**
   * Always get a container back
   *
   * @static
   * @param {KEY_CONTAINER | import('../../event-driven-web-components-prototypes/src/controllers/Crypto.js').KEY | any} keyContainer
   * @returns {KEY_CONTAINER | any}
   */
  static getKeyContainer (keyContainer) {
    if (typeof keyContainer === 'string') {
      try {
        keyContainer = JSON.parse(keyContainer)
      } catch (error) {
        return null
      }
    }
    return keyContainer.key?.jsonWebKey
      ? keyContainer
      : keyContainer.jsonWebKey
        ? { key: keyContainer }
        : { key: { jsonWebKey: keyContainer } }
  }

  static get randomNamePrefix () {
    return 'no-key-name-'
  }

  static get randomName () {
    return `${Keys.randomNamePrefix}${new Date().getUTCMilliseconds()}`
  }

  get globalEventTarget () {
    // @ts-ignore
    return this._globalEventTarget || (this._globalEventTarget = self.Environment?.activeRoute || document.body)
  }
}
