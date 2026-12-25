// @ts-check

import * as Y from './dependencies/yjs.js'

// https://github.com/yjs
/**
 * Constructor options
 @typedef {{
  namespace?: string,
  room?: string,
  websocketUrl?: string,
  webrtcUrl?: string
 }} options
*/

/**
 * this.init() result with Yjs and Providers
 @typedef {Promise<{ doc: import("./dependencies/yjs").Doc, providers: Promise<Providers>}>} YJS
*/

/**
 * Different Providers
 @typedef {import("./dependencies/y-websocket").WebsocketProvider | import("./dependencies/y-webrtc").WebrtcProvider | import("./dependencies/y-webrtc-trystero").TrysteroProvider} ProviderTypes
*/

/**
 * Provider names
 @typedef {
  'websocket' | 'webrtc'
 } ProviderNames
*/

/**
 * Provider attribute names
 @typedef {
  'websocket-url' | 'webrtc-url'
 } ProviderAttributeNames
*/

/**
 * Provider container
 @typedef {
  Map<ProviderNames, Map<string, ProviderTypes>>
 } Providers
*/

/**
 * initial local state field user
 @typedef {{
  epoch: string,
  sessionEpoch: string,
  localEpoch: string,
  fingerprint?: string,
  userAgent: string,
  uid: string,
  awarenessEpoch?: string
  }} InitialUserValue
*/

// Events:
/**
 * outgoing event
 @typedef {{
  yjs: Promise<{ doc: import("./dependencies/yjs").Doc, providers: Providers}>,
  room: Promise<string>,
 }} LoadEventDetail
*/

/**
 * AwarenessUpdateChangeEvent can be triggered manually, when there is no provider active, to create uid, etc. Then some values are null.
 * outgoing event
 @typedef {{
  provider: ProviderTypes | null,
  providers: Providers,
  isProviderConnected: (ProviderTypes, string) => boolean,
  name: ProviderNames | null,
  url: URL | string,
  awareness: any,
  changes?: any,
  stateValues?: any,
  room: string
 } & InitialUserValue} AwarenessUpdateChangeEventDetail
*/

/**
 * outgoing event
 @typedef {{
  providers: Providers,
  isProviderConnected: (ProviderTypes, string) => boolean,
  websocketUrl: string,
  webrtcUrl: string,
  locationHref: string
 }} ProvidersUpdateEventDetail
*/

/**
 * ingoing event
 @typedef {{
  command: string,
  arguments: any[],
  resolve?: any,
  observe?: boolean | string,
  observeDeep?: boolean,
  id?: string
 }} DocEventDetail
*/

/**
 * outgoing event
 @typedef {{
  command: string,
  arguments: any[],
  type: any,
  id?: string,
  room: string,
  doc: Y.Doc
 }} DocResultEventDetail
*/

/**
 * ingoing event
 @typedef {{
  command: string,
  resolve?: any,
  id?: string
 }} NewTypeEventDetail
*/

/**
 * outgoing event
 @typedef {{
  command: string,
  type: any,
  id?: string,
  room: Promise<string>
 }} NewTypeResultEventDetail
*/

/**
 * outgoing event
 @typedef {{
  yjsEvent: any,
  type: any,
  id: string,
  room: Promise<string>
 }} ObserveEventDetail
*/

/**
 * ingoing event
 @typedef {{
  resolve?: any;
 }} GetProvidersEventDetail
*/

/**
 * ingoing event
 @typedef {{
  websocketUrl?: string,
  webrtcUrl?: string,
  noHistory?: boolean,
  resolve?: any
 }} UpdateProvidersEventDetail
*/

/**
 * ingoing event
 @typedef {{
  resolve?: any,
 }} LoadIndexeddbEventDetail
*/

/**
 * outgoing event
 @typedef {{
  indexeddb: import("./dependencies/y-indexeddb"),
  indexeddbPersistence: import("./dependencies/y-indexeddb").IndexeddbPersistence,
  data: any,
  room: Promise<string>
 }} IndexeddbSyncedEventDetail
*/

/**
 * ingoing event
 @typedef {{
  value: Object<string, any>,
  overwrite?: boolean
 }} SetLocalStateEventDetail
*/

/**
 * ingoing event
 @typedef {{
  key?: string,
  value: Object<string, any>,
  overwrite?: boolean
 }} SetLocalStateFieldEventDetail
*/

/**
 * ingoing event
 @typedef {{
  resolve?: any,
 }} GetRoomEventDetail
*/

/**
 * ingoing event
 @typedef {{
  room: string,
  resolve?: any
 }} SetRoomEventDetail
*/

/**
 * outgoing event
 @typedef {{
  resolve: any,
 }} RequestRoomEventDetail
*/

/* global document */
/* global self */
/* global CustomEvent */
/* global location */
/* global history */
/* global HTMLElement */

// Supported attributes:
// Attribute {websocket-url} string comma separated list of all websocket urls
// Attribute {webrtc-url} string comma separated list of all webrtc urls
// Attribute {indexeddb} has use indexeddb
// Attribute {no-history} has don't write to the url with history.replaceState
// Attribute {no-url-params} has don't use the url params
// Attribute {no-blur} don't react with awareness on blur
// Attribute {keep-alive} don't disconnect providers on disconnected callback
// Attribute {namespace} string default is yjs-, which gets prepend to each outgoing event string as well as on each listener event string
// Attribute {room} string is the room name at webrtc and websocket as well as the key for the indexeddb

/**
 * EventDrivenYjs is a helper to bring the docs events into a truly event driven environment
 *
 * @export
 * @function EventDrivenYjs
 * @param {CustomElementConstructor} [ChosenHTMLElement = HTMLElement]
 * @return {CustomElementConstructor | *}
 */
export const EventDrivenYjs = (ChosenHTMLElement = HTMLElement) => class EventDrivenYjs extends ChosenHTMLElement {
  static get observedAttributes () {
    return ['websocket-url', 'webrtc-url', 'room']
  }

  /**
   * Creates an instance of EventDrivenYjs. The constructor will be called for every custom element using this class when initially created.
   *
   * @param {options} [options = {namespace=undefined, room=undefined}]
   * @param {*} args
   */
  constructor (options = { namespace: undefined, room: undefined }, ...args) {
    super(...args)

    this.url = new URL(location.href)
    this.importMetaUrl = import.meta.url.replace(/(.*\/)(.*)$/, '$1')
    /**
     * @type {Providers}
     */
    this.providers = new Map()
    this.providers.set('websocket', new Map())
    this.providers.set('webrtc', new Map())
    this.hasProvider = (providers = this.providers) => Array.from(providers).some(([name, providerMap]) => providerMap.size)
    /**
     * keep track of all awareness to which we have an event listener
     *
     * @type {any}
     */
    this.awarenesses = []
    /**
     * keep the locale states before blur or unload in this array which is length an pos synced to this.awarenesses
     *
     * @type {any}
     */
    this.awarenessLocalStates = []

    // set attribute namespace
    if (options.namespace) this.namespace = options.namespace
    else if (!this.namespace) this.namespace = 'yjs-'

    // set attribute room, which must be available at init/updateProvider and can only be set once
    /** @type {(any)=>void} */
    this.roomResolve = room => room
    this.room = new Promise(resolve => (this.roomResolve = resolve))
    // @ts-ignore
    if (!this.hasAttribute('no-url-params') && this.url.searchParams.get('room')) this.room = Promise.resolve(this.url.searchParams.get('room'))
    else if (options.room) this.room = Promise.resolve(options.room)
    // @ts-ignore
    else if (this.hasAttribute('room')) this.room = Promise.resolve(this.getAttribute('room'))
    // @ts-ignore
    this.room.done = false
    // @ts-ignore
    this.room.finally(() => (this.room.done = true))

    // set attribute websocket-url
    // @ts-ignore
    if (!this.hasAttribute('no-url-params') && this.url.searchParams.get('websocket-url')) this.websocketUrl = this.url.searchParams.get('websocket-url')
    else if (options.websocketUrl) this.websocketUrl = options.websocketUrl
    else if (!this.websocketUrl && (
      (!this.hasAttribute('no-url-params') && this.url.searchParams.has('websocket-url')) ||
      Object.hasOwnProperty.call(options, 'websocketUrl') ||
      this.hasAttribute('websocket-url')
    )) this.websocketUrl = '' // 'wss://demos.yjs.dev'

    // set attribute webrtc-url
    // @ts-ignore
    if (!this.hasAttribute('no-url-params') && this.url.searchParams.get('webrtc-url')) this.webrtcUrl = this.url.searchParams.get('webrtc-url')
    else if (options.webrtcUrl) this.webrtcUrl = options.webrtcUrl
    else if (!this.webrtcUrl && (
      (!this.hasAttribute('no-url-params') && this.url.searchParams.has('webrtc-url')) ||
      Object.hasOwnProperty.call(options, 'webrtcUrl') ||
      this.hasAttribute('webrtc-url')
    )) this.webrtcUrl = '' // 'wss://signaling.yjs.dev,wss://y-webrtc-signaling-eu.herokuapp.com,wss://y-webrtc-signaling-us.herokuapp.com'

    // Events:
    /**
     * consume doc commands to yjs through events
     *
     * @param {any & {detail: DocEventDetail}} event
     */
    this.docEventListener = async event => {
      if (event.detail.command && typeof event.detail.command === 'string') {
        const yjs = await this.yjs
        if (['getMap', 'getArray', 'getText', 'getXmlFragment'].includes(event.detail.command)) {
          if (!Array.isArray(event.detail.arguments)) return console.error('EventDrivenYjs expects an arguments array with the command string at [0]', event.detail.arguments)
          // namespace the yjs objects name with the room name
          event.detail.arguments[0] = `${await this.room}-${event.detail?.arguments[0]}`
        }
        const type = yjs.doc[event.detail.command](...event.detail.arguments)
        if (event.detail.observe) {
          type[event.detail.observeDeep
            ? 'observeDeep'
            : 'observe'
          ](yjsEvent => this.dispatch(typeof event.detail.observe === 'string' ? event.detail.observe : `${this.namespace}observe`,
            /** @type {ObserveEventDetail} */
            {
              yjsEvent,
              type,
              id: event.detail.id,
              room: this.room
            }
          ))
        }
        /** @type {DocResultEventDetail} */
        const detail = {
          command: event.detail.command,
          arguments: event.detail.arguments,
          type,
          id: event.detail.id,
          room: await this.room,
          doc: yjs.doc
        }
        if (event.detail.resolve) return event.detail.resolve(detail)
        this.dispatch(`${this.namespace}doc-result`, detail)
        // use a separate controller regarding doc-actions on the above created type
      }
    }

    /**
     * consume api commands to yjs through events, expl.: const yarrayNested = new Y.Array()
     *
     * @param {any & {detail: NewTypeEventDetail}} event
     */
    this.newTypeEventListener = event => {
      if (event.detail.command && typeof event.detail.command === 'string') {
        const type = new Y[event.detail.command]()
        /** @type {NewTypeResultEventDetail} */
        const detail = {
          command: event.detail.command,
          type,
          id: event.detail.id,
          room: this.room
        }
        if (event.detail.resolve) return event.detail.resolve(detail)
        this.dispatch(`${this.namespace}type-result`, detail)
        // use a separate controller regarding doc-actions on the above created type
      }
    }

    /**
     * subscribe to url changes
     *
     * trigger this event by history navigation of the browser
     * don't hijack this by history.pushState(state, '', url) through a proxy analog https://github.com/Weedshaker/event-driven-web-components-router/blob/master/src/Router.js#L142 but use the events set-room and update-providers to change the url parameters
     *
     * @param {PopStateEvent} event
     */
    this.popstateEventListener = async event => {
      const newUrl = new URL(location.href)
      const oldRoom = this.url.searchParams.get('room')
      if (!oldRoom && newUrl.searchParams.get('room')) this.roomResolve(newUrl.searchParams.get('room'))
    }

    /**
     * getAttribute webrtc-url & websocket-url through event
     *
     * @param {any & {detail: GetProvidersEventDetail}} event
     */
    this.getProvidersEventListener = async event => {
      await (await this.yjs).providers
      const detail = {
        providers: this.providers,
        isProviderConnected: this.isProviderConnected,
        websocketUrl: this.websocketUrl,
        webrtcUrl: this.webrtcUrl,
        locationHref: location.href
      }
      if (event && event.detail && event.detail.resolve) return event.detail.resolve(detail)
      this.dispatch(`${this.namespace}providers`, detail)
    }

    /**
     * setAttribute webrtc-url & websocket-url through event
     *
     * @param {any & {detail: UpdateProvidersEventDetail}} event
     */
    this.updateProvidersEventListener = async event => {
      await (await this.yjs).providers
      if (event.detail.noHistory) this.setAttribute('no-history', event.detail.noHistory)
      if (event.detail.websocketUrl !== undefined) this.setAttribute('websocket-url', event.detail.websocketUrl)
      if (event.detail.webrtcUrl !== undefined) this.setAttribute('webrtc-url', event.detail.webrtcUrl)
      await (await this.yjs).providers
      const detail = {
        providers: this.providers,
        isProviderConnected: this.isProviderConnected,
        websocketUrl: this.websocketUrl,
        webrtcUrl: this.webrtcUrl,
        locationHref: location.href
      }
      if (event && event.detail && event.detail.resolve) return event.detail.resolve(detail)
      this.dispatch(`${this.namespace}providers`, detail)
    }

    let indexeddbPersistence
    /**
     * @param {any & {detail: LoadIndexeddbEventDetail}} event
     * @param {import("./dependencies/yjs").Doc | any} [doc=this.yjs.doc]
     * @return {Promise<void>}
     */
    this.loadIndexeddbEventListener = async (event, doc) => {
      if (!doc) doc = (await this.yjs).doc
      // destroy previous, older persistence
      if (indexeddbPersistence) indexeddbPersistence.destroy()
      /** @type {import("./dependencies/y-indexeddb")} */
      const indexeddb = await this.importIndexeddb
      /** @type {import("./dependencies/y-indexeddb").IndexeddbPersistence} */
      indexeddbPersistence = new indexeddb.IndexeddbPersistence(await this.room, doc)
      indexeddbPersistence.whenSynced.then(data => {
        /** @type {IndexeddbSyncedEventDetail} */
        const detail = {
          indexeddb,
          indexeddbPersistence,
          data,
          room: this.room
        }
        if (event && event.detail && event.detail.resolve) return event.detail.resolve(detail)
        this.dispatch(`${this.namespace}indexeddb-synced`, detail)
        this.setAttribute('indexeddb', '')
      })
    }

    /**
     * set all awarenesses local state
     *
     * @param {any & {detail: SetLocalStateEventDetail}} event
     */
    this.setLocalStateEventListener = async event => {
      await this.yjs
      if (event.detail.value) {
        this.awarenesses.forEach(awareness => awareness.setLocalState(event.detail.overwrite
          ? event.detail.value
          : {
              ...(awareness.getLocalState() || {}),
              ...event.detail.value
            }
        ))
      }
    }
    /**
     * set all awarenesses local state field
     *
     * @param {any & {detail: SetLocalStateFieldEventDetail}} event
     */
    this.setLocalStateFieldEventListener = async event => {
      await this.yjs
      if (event.detail.value) {
        this.awarenesses.forEach(awareness => {
          const key = event.detail.key || 'user'
          awareness.setLocalStateField(key, event.detail.overwrite
            ? event.detail.value
            : {
                ...(awareness.getLocalState()[key] || {}),
                ...event.detail.value
              }
          )
        })
      }
    }

    /**
     * set the room
     *
     * @param {any & {detail: SetRoomEventDetail}} event
     */
    this.setRoomEventListener = (event = undefined) => {
      if (event?.detail?.room) this.roomResolve(event.detail.room)
      const detail = { room: this.room, locationHref: location.href }
      if (event?.detail?.resolve) return event.detail.resolve(detail)
      this.dispatch(`${this.namespace}room`, detail)
    }

    /**
     * deliver the room
     *
     * @param {any & {detail: GetRoomEventDetail}} event
     */
    this.getRoomEventListener = event => {
      const detail = { room: this.room, locationHref: location.href }
      if (event && event.detail && event.detail.resolve) return event.detail.resolve(detail)
      this.dispatch(`${this.namespace}room`, detail)
    }

    // snapshot is going to be added as magnet and cid param to url
    this.takeSnapshotEventListener = event => {
      if (event.detail.resolve) return this.takeSnapshot().then(() => event.detail.resolve())
      this.takeSnapshot()
    }

    // https://docs.yjs.dev/api/about-awareness#awareness-crdt-api
    // set the last known local state on focus, connected
    this.visibilitychangeEventListener = async event => {
      if (document.hidden) return
      await (await this.yjs).providers
      this.awarenesses.forEach((awareness, i) => {
        if (this.awarenessLocalStates[i] && !awareness.getLocalState()) awareness.setLocalState(this.awarenessLocalStates[i])
      })
    }
    this.beforeunloadEventListener = async event => this.blurEventListener()
    // save the last known local state and set the local state to null on blur, disconnect or unload
    this.blurEventListener = async event => {
      await (await this.yjs).providers
      this.awarenesses.forEach((awareness, i) => {
        let localState
        if ((localState = awareness.getLocalState())) {
          this.awarenessLocalStates[i] = localState
          awareness.setLocalState(null)
        }
      })
    }

    /** @type {YJS} */
    this.yjs = this.init()
    // delay indexeddb updates until the document and its docEventListeners are ready
    if (this.hasAttribute('indexeddb')) this.yjs.then(({ doc }) => this.loadIndexeddbEventListener(undefined, doc))
  }

  /**
   * initialize the yjs doc
   *
   * @return {YJS}
   */
  async init () {
    const doc = new Y.Doc()
    // load torrent and ipfs if url params are available
    if (this.url.searchParams.has('magnet')) {
      const loadAndApplyUpdate = async () => {
        const room = await this.room
        new Promise(resolve => this.dispatchEvent(new CustomEvent('webtorrent-add', {
          detail: {
            room,
            resetResume: true,
            isSelf: true,
            // @ts-ignore
            torrentId: `${decodeURIComponent(this.url.searchParams.get('magnet'))}${this.url.searchParams.has('cid') ? `&cid=${this.url.searchParams.get('cid')}` : ''}`,
            resolve
          },
          bubbles: true,
          cancelable: true,
          composed: true
        }))).then(({ torrent, streamToServerReadyPromise, error }) => {
          if (error) return
          // if service worker is running
          if (streamToServerReadyPromise.done) {
            const applyUpdate = async () => {
              if (!torrent.files?.[0] || !torrent.files[0].name?.includes(room)) return
              // other rooms cid would get applied but has no effect on the actual room running according to tests
              Y.applyUpdate(doc, new Uint8Array(await torrent.files[0].arrayBuffer()))
            }
            if (torrent.ready) {
              applyUpdate()
            } else {
              torrent.on('ready', applyUpdate)
            }
          } else if (this.url.searchParams.has('cid')) {
            // NOTE: !streamToServerReadyPromise.done is only when sw is not running. We could src/controllers/Webtorrent.js:382 (this.webtorrentSeedEventListener) feed the files back through webtorrent-seed but at this stage it is regarded unnecessary.
            new Promise(resolve => this.dispatchEvent(new CustomEvent('ipfs-cat', {
              detail: {
                torrent,
                room,
                cid: this.url.searchParams.get('cid'),
                resolve
              },
              bubbles: true,
              cancelable: true,
              composed: true
            }))).then(async result => {
              if (!result.files?.[0] || !result.files[0].name?.includes(room)) return
              // other rooms cid would get applied but has no effect on the actual room running according to tests
              Y.applyUpdate(doc, new Uint8Array(await result.files[0].arrayBuffer()))
            })
          }
        })
      }
      if (document.body.hasAttribute('webtorrent-ready')) {
        loadAndApplyUpdate()
      } else {
        const webtorrentReadyEventListener = event => {
          if (event.detail.ready) {
            loadAndApplyUpdate()
          } else {
            document.body.addEventListener('webtorrent-ready', webtorrentReadyEventListener, { once: true })
          }
        }
        document.body.addEventListener('webtorrent-ready', webtorrentReadyEventListener, { once: true })
      }
    }
    const providers = this.updateProviders(doc, undefined, 'init')
    return { doc, providers }
  }

  /**
   * create or destory providers as required
   *
   * @param {import("./dependencies/yjs").Doc | any} [doc=this.yjs.doc]
   * @param {'websocket-url' | 'webrtc-url'} [name=undefined]
   * @param {string} [message=undefined]
   * @return {Promise<Providers>}
   */
  async updateProviders (doc, name, message) {
    if (!doc) doc = (await this.yjs).doc
    const room = await this.room

    if (!name || name === 'websocket-url') {
      /** @type {Map<string, ProviderTypes>} */
      // @ts-ignore
      const websocketMap = this.providers.get('websocket')
      if (this.websocketUrl) {
        const hostnames = []
        /** @type {URL[]} */
        // @ts-ignore
        const websocketUrls = this.websocketUrl.split(',').map(websocketUrl => {
          try {
            return new URL(EventDrivenYjs.replaceHost(websocketUrl))
          } catch (error) {
            return null
          }
        }).filter(websocketUrl => {
          if (!websocketUrl) return false
          if (hostnames.includes(websocketUrl.hostname)) return false
          hostnames.push(websocketUrl.hostname)
          return true
        })
        this.websocketUrl = websocketUrls.join(',')
        websocketMap.forEach(
          /**
           * @param {ProviderTypes} provider
           * @param {string} url
           */
          (provider, url) => {
            if (!websocketUrls.some(websocketUrl => (websocketUrl.href === url))) {
              // @ts-ignore
              provider?.disconnect()
              this.dispatch(`${this.namespace}unsubscribe-notifications`, {
                url: (new URL(url)).origin,
                room
              })
            }
          }
        )
        /** @type {import("./dependencies/y-websocket")} */
        const websocket = await this.importWebsocket
        websocketUrls.forEach(websocketUrl => {
          if (websocketMap.has(websocketUrl.href)) {
            // @ts-ignore
            websocketMap.get(websocketUrl.href)?.connect()
          } else {
            let provider
            try {
              provider = new websocket.WebsocketProvider(self.decodeURIComponent(websocketUrl.origin), `${room}${websocketUrl.search}`, doc)
              const url = new URL(provider.url) // eslint-disable-line
              // grab and remove query parameters from websocketUrl and add those to the room, for passing it to the websocket req.url
              websocketMap.set(websocketUrl.href, provider)
            } catch (error) {
              provider?.destroy()
              console.warn('Websocket overloaded!')
              this.dispatch('has-problems', { type: 'websocket' })
            }
          }
        })
      } else {
        websocketMap.forEach(
          /**
           * @param {ProviderTypes} provider
           */
          (provider, url) => {
            // @ts-ignore
            provider?.disconnect()
            this.dispatch(`${this.namespace}unsubscribe-notifications`, {
              url: (new URL(url)).origin,
              room
            })
          }
        )
      }
    }

    if (!name || name === 'webrtc-url') {
      /** @type {Map<string, ProviderTypes>} */
      // webrtcMap hold only two items: 1. webrtcTrysteroUrl, 2. webrtcUrl without webrtc-trystero
      // @ts-ignore
      const webrtcMap = this.providers.get('webrtc')
      if (this.webrtcUrl) {
        let webrtcTrysteroUrl = ''
        const hostnames = []
        /** @type {string[]} */
        // @ts-ignore
        let webrtcUrls = this.webrtcUrl.split(',').map(url => {
          try {
            if (url.includes('webrtc-trystero')) webrtcTrysteroUrl = url
            return new URL(EventDrivenYjs.replaceHost(url))
          } catch (error) {
            return null
          }
        }).filter(url => {
          if (!url) return false
          if (hostnames.includes(url.hostname)) return false
          hostnames.push(url.hostname)
          return true
          // @ts-ignore
        }).map(url => self.decodeURIComponent(url.href))
        // this.webrtcUrl includes the webrtc-trystero url
        this.webrtcUrl = webrtcUrls.join(',')
        // webrtcUrl is without webrtc-trystero url and used for the webrtcMap
        const webrtcUrl = (webrtcUrls = webrtcUrls.filter(url => {
          if (url.includes('webrtc-trystero')) return false
          return true
        })).join(',')
        // destroy
        webrtcMap.forEach(
          /**
           * @param {ProviderTypes} provider
           * @param {string} url
           */
          (provider, url) => {
            if (url.includes('webrtc-trystero') ? !this.webrtcUrl.includes('webrtc-trystero') : webrtcUrl !== url) {
              // @ts-ignore
              provider?.destroy()
              if (url.includes('webrtc-trystero')) this._importWebrtcTrystero = null // force trystero to create a new instance with new selfId
              webrtcMap.delete(url)
            }
          }
        )
        /** @type {import("./dependencies/y-webrtc")} */
        const webrtc = await this.importWebrtc
        if (webrtcMap.has(webrtcUrl)) {
          // @ts-ignore
          if (typeof webrtcMap.get(webrtcUrl)?.connect === 'function') webrtcMap.get(webrtcUrl).connect()
        } else {
          // grab and remove query parameters from websocketUrl and add those to the room, for passing it to the websocket req.url
          if (webrtcUrls.length) {
            try {
              webrtcMap.set(webrtcUrl, new webrtc.WebrtcProvider(room, doc,
                {
                  signaling: webrtcUrls
                }
              ))
            } catch (error) {
              console.warn('WebRTC overloaded!')
              this.dispatch('has-problems', { type: 'webrtc' })
            }
          }
        }
        if (webrtcMap.has(webrtcTrysteroUrl)) {
          // @ts-ignore
          if (typeof webrtcMap.get(webrtcTrysteroUrl)?.connect === 'function') webrtcMap.get(webrtcTrysteroUrl).connect()
        } else {
          // webrtc-trystero
          if (webrtcTrysteroUrl) {
            /** @type {import("./dependencies/y-webrtc-trystero.js")} */
            const webrtcTrystero = await this.importWebrtcTrystero
            // don't set it to webrtcMap, since it shall not be destroyed
            try {
              webrtcMap.set(webrtcTrysteroUrl, new webrtcTrystero.TrysteroProvider(room, doc,
                {
                  appId: 'decentral.ninja'
                }
              ))
            } catch (error) {
              console.warn('Trystero overloaded!')
              this.dispatch('has-problems', { type: 'webrtc-trystero' })
            }
          }
        }
      } else {
        webrtcMap.forEach(
          /**
           * @param {ProviderTypes} provider
           */
          (provider, url) => {
            // @ts-ignore
            provider?.destroy()
            if (url.includes('webrtc-trystero')) this._importWebrtcTrystero = null // force trystero to create a new instance with new selfId
            webrtcMap.delete(url)
          }
        )
      }
    }

    /** @type {InitialUserValue} */
    const initialUserValue = {
      epoch: this.epoch, // first script execution time
      sessionEpoch: await this.getEpochStorage('session'),
      localEpoch: await this.getEpochStorage('local'),
      // fingerprint: await this.fingerprint, // off: not in use, published the visitorId to all peers; getter :1314 kept
      userAgent: navigator.userAgent,
      // TODO: Already tried: https://github.com/jackspirou/clientjs and now https://fingerprintjs.github.io/fingerprintjs/ but both libraries do not deliver consistent fingerprints, means the same browser with the same localStorage would get different fingerprints assigned. Conclusion: Using the uuid with the timestamp for this uid property.
      // uid: JSON.stringify({ ...JSON.parse(await this.getEpochStorage('local')), fingerprint: await this.fingerprint })
      uid: await this.getEpochStorage('local')
    }

    /**
     * listen to awareness update & change
     *
     * @param {ProviderTypes | null} provider
     * @param {ProviderNames | null} name
     * @param {string} url
     */
    const awarenessAddEventListener = (provider, name, url) => {
      if (provider) {
        if (this.awarenesses.includes(provider.awareness)) return
        this.awarenesses.push(provider.awareness)
      }
      /** @type {AwarenessUpdateChangeEventDetail} */
      const detail = {
        provider,
        providers: this.providers,
        isProviderConnected: this.isProviderConnected,
        name,
        // webrtc handles multiple urls for signaling, thats why this provider has no valid url, eg: ws://localhost:1234,ws://localhost:4444
        url: !url || name === 'webrtc' ? url : new URL(url),
        room,
        awareness: provider?.awareness,
        ...initialUserValue
      }
      if (provider) {
        // awareness events
        // https://docs.yjs.dev/api/about-awareness#awareness-crdt-api
        provider.awareness.on('update', changes => this.dispatch(`${this.namespace}${name}-awareness-update`,
          /** @type {AwarenessUpdateChangeEventDetail} */
          {
            ...detail,
            awarenessEpoch: EventDrivenYjs.epochDateNow, // awareness update time
            changes,
            stateValues: Array.from(provider.awareness.getStates().values())
          }
        ))
        provider.awareness.on('change', changes => this.dispatch(`${this.namespace}${name}-awareness-change`,
          /** @type {AwarenessUpdateChangeEventDetail} */
          {
            ...detail,
            awarenessEpoch: EventDrivenYjs.epochDateNow, // awareness update time
            changes,
            stateValues: Array.from(provider.awareness.getStates().values())
          }
        ))
        // set the initial user local state field
        provider.awareness.setLocalStateField('user', initialUserValue)
      } else {
        // no providers but trigger the event listener awarenessChangeEventListener at src/es/event-driven-web-components-yjs/src/es/controllers/Users.js:108 by using webrtc-awareness-change
        this.dispatch(`${this.namespace}webrtc-awareness-change`,
          /** @type {AwarenessUpdateChangeEventDetail} */
          {
            ...detail,
            awarenessEpoch: EventDrivenYjs.epochDateNow, // awareness update time
            changes: null,
            stateValues: null
          }
        )
      }
    }
    // loop each provider to add awareness event listener
    if (this.hasProvider()) {
      this.providers.forEach(
        /**
         * @param {Map<string, ProviderTypes>} providerMap
         * @param {ProviderNames} name
         */
        (providerMap, name) => providerMap.forEach(
          /**
           * @param {ProviderTypes} provider
           * @param {string} url
           */
          (provider, url) => awarenessAddEventListener(provider, name, url)
        )
      )
    } else {
      // no event is fired when there is no provider where no awareness gets connected, so we send the initial values about the own user manually
      awarenessAddEventListener(null, null, '')
    }
    // without timeout this gets fired on boot up twice, since init and attribute changed call update providers
    clearTimeout(this._updateProviderTimeoutId)
    this._updateProviderTimeoutId = setTimeout(() => {
      this.dispatch(`${this.namespace}providers-update`,
        /** @type {ProvidersUpdateEventDetail} */
        {
          providers: this.providers,
          isProviderConnected: this.isProviderConnected,
          websocketUrl: this.websocketUrl,
          webrtcUrl: this.webrtcUrl,
          locationHref: location.href,
          message
        }
      )
    }, 50)
    return this.providers
  }

  /**
   * sets all providers (related attributes) to empty strings
   *
   * @return {Promise<void>}
   */
  async disconnectAllProviders () {
    /**
     * @param {ProviderAttributeNames} name
     * @param {Map<ProviderAttributeNames, string | null>} memory
     * @return {Map<ProviderAttributeNames, string | null>}
     */
    const removeAttributes = (name, memory) => {
      if (this.hasAttribute(name)) {
        memory.set(name, this.getAttribute(name))
        this.removeAttribute(name)
      }
      return memory
    }
    /** @type {Map<ProviderAttributeNames, string | null>} */
    this.removedAttributes = new Map()
    removeAttributes('websocket-url', this.removedAttributes)
    removeAttributes('webrtc-url', this.removedAttributes);
    (await this.yjs).providers = this.updateProviders(undefined, undefined, 'disconnectAllProviders')
  }

  /**
   * recovers all providers
   *
   * @return {Promise<void>}
   */
  async reconnectAllProviders () {
    if (!this.removedAttributes) return
    this.removedAttributes.forEach(
      /**
       * @param {string | null} value
       * @param {ProviderAttributeNames} name
       */
      (value, name) => {
        if (!this.hasAttribute(name)) this.setAttribute(name, value || '')
      }
    )
    delete this.removedAttributes;
    (await this.yjs).providers = this.updateProviders(undefined, undefined, 'reconnectAllProviders')
  }

  /**
   * ensure url location search consistency
   *
   * @return {Promise<void>}
   */
  async fixUrlSearchParams () {
    if (location.search !== this.url.search) {
      this.replaceState('room', await this.room || '')
      this.replaceState('websocket-url', this.websocketUrl || '')
      this.replaceState('webrtc-url', this.webrtcUrl || '')
    }
  }

  /**
   * Lifecycle callback, triggered when node is attached to the dom
   *
   * @return {void}
   */
  connectedCallback () {
    this.addEventListener(`${this.namespace}doc`, this.docEventListener)
    this.addEventListener(`${this.namespace}api`, this.newTypeEventListener)
    this.addEventListener(`${this.namespace}get-providers`, this.getProvidersEventListener)
    this.addEventListener(`${this.namespace}update-providers`, this.updateProvidersEventListener)
    this.addEventListener(`${this.namespace}load-indexeddb`, this.loadIndexeddbEventListener)
    this.addEventListener(`${this.namespace}set-local-state`, this.setLocalStateEventListener)
    this.addEventListener(`${this.namespace}set-local-state-field`, this.setLocalStateFieldEventListener)
    this.addEventListener(`${this.namespace}set-room`, this.setRoomEventListener)
    this.addEventListener(`${this.namespace}get-room`, this.getRoomEventListener)
    this.addEventListener(`${this.namespace}take-snapshot`, this.takeSnapshotEventListener)
    this.visibilitychangeEventListener()
    self.addEventListener('visibilitychange', this.visibilitychangeEventListener)
    if (!this.hasAttribute('no-blur')) self.addEventListener('blur', this.blurEventListener)
    self.addEventListener('beforeunload', this.beforeunloadEventListener)
    self.addEventListener('popstate', this.popstateEventListener)
    this.globalEventTarget.setAttribute(`${this.namespace}load`, 'true')
    this.dispatch(`${this.namespace}load`,
      /** @type {LoadEventDetail} */
      {
        yjs: this.yjs,
        room: this.room
      }
    )
    // @ts-ignore
    if (!this.room.done) {
      this.dispatch(`${this.namespace}request-room`,
      /** @type {RequestRoomEventDetail} */
        {
          resolve: this.roomResolve
        }
      )
    }
    this.reconnectAllProviders()
    this.fixUrlSearchParams()
    // make sure, that indexeddb did not get deleted in the meantime, otherwise make a new indexeddbPersistence
    if (this.hasAttribute('indexeddb')) {
      Promise.all([self.indexedDB.databases(), this.room]).then(([databases, roomName]) => {
        // delay indexeddb updates until the document and its docEventListeners are ready
        if (!databases.map(database => database.name).includes(roomName)) this.yjs.then(({ doc }) => this.loadIndexeddbEventListener(undefined, doc))
      })
    }
  }

  /**
   * Lifecycle callback, triggered when node is detached from the dom
   *
   * @return {void}
   */
  disconnectedCallback () {
    this.removeEventListener(`${this.namespace}doc`, this.docEventListener)
    this.removeEventListener(`${this.namespace}api`, this.newTypeEventListener)
    this.removeEventListener(`${this.namespace}get-providers`, this.getProvidersEventListener)
    this.removeEventListener(`${this.namespace}update-providers`, this.updateProvidersEventListener)
    this.removeEventListener(`${this.namespace}load-indexeddb`, this.loadIndexeddbEventListener)
    this.removeEventListener(`${this.namespace}set-local-state`, this.setLocalStateEventListener)
    this.removeEventListener(`${this.namespace}set-local-state-field`, this.setLocalStateFieldEventListener)
    this.removeEventListener(`${this.namespace}set-room`, this.setRoomEventListener)
    this.removeEventListener(`${this.namespace}get-room`, this.getRoomEventListener)
    this.removeEventListener(`${this.namespace}take-snapshot`, this.takeSnapshotEventListener)
    this.blurEventListener()
    self.removeEventListener('visibilitychange', this.visibilitychangeEventListener)
    if (!this.hasAttribute('no-blur')) self.removeEventListener('blur', this.blurEventListener)
    self.removeEventListener('beforeunload', this.beforeunloadEventListener)
    self.removeEventListener('popstate', this.popstateEventListener)
    this.globalEventTarget.removeAttribute(`${this.namespace}load`)
    if (!this.hasAttribute('keep-alive')) this.disconnectAllProviders()
  }

  async attributeChangedCallback (name, oldValue, newValue) {
    newValue = this.getAttribute(name) // the new value eventually already changed, here we make sure to work with the most recent
    if ((name === 'websocket-url' || name === 'webrtc-url') && oldValue !== newValue) {
      this.replaceState(name, newValue);
      (await this.yjs).providers = this.updateProviders(undefined, name, 'attributeChangedCallback')
    } else if (name === 'room' && !oldValue && newValue) {
      this.replaceState(name, newValue)
      this.roomResolve(newValue)
    }
  }

  /**
   * create or destory providers as required
   *
   * @param {import("./dependencies/yjs").Doc | any} [doc=this.yjs.doc]
   * @param {string} [room=undefined]
   * @return {Promise<void>}
   */
  async takeSnapshot (doc, room) {
    if (!doc) doc = (await this.yjs).doc
    if (!room) room = await this.room
    const files = [new File(
      [Y.encodeStateAsUpdate(doc)],
      `${room}.yjs`,
      { type: 'application/octet-stream' }
    )]
    return new Promise(resolve => this.dispatchEvent(new CustomEvent('webtorrent-seed', {
      detail: {
        room,
        input: files,
        resolve
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))).then(({ torrent }) => new Promise(resolve => this.dispatchEvent(new CustomEvent('ipfs-seed', {
      detail: {
        torrent,
        input: files,
        resolveCid: resolve
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))).then(({ cid, error }) => [torrent, cid, error])).then(([torrent, cid, error]) => {
      if (error) return
      // TODO: remove bug fix after July 2026
      // fix bug not using encodeURIComponent which populated the chat urls with prop: tr and dn
      if (this.url.searchParams.has('tr')) this.url.searchParams.delete('tr')
      if (this.url.searchParams.has('dn')) this.url.searchParams.delete('dn')
      this.replaceState('magnet', encodeURIComponent(torrent.magnetURI))
      this.replaceState('cid', cid)
    })
  }

  /**
   * replaceState to History
   *
   * @param {string} key
   * @param {string} value
   * @return {void}
   */
  replaceState (key, value) {
    const oldValue = this.url.searchParams.get(key)
    if (!this.hasAttribute('no-history') && this.isConnected && oldValue !== value) {
      if (!value) {
        this.url.searchParams.delete(key)
      } else {
        this.url.searchParams.set(key, value)
      }
      history.replaceState(history.state, document.title, this.url.href)
    }
  }

  /**
   * dispatchEvent function which chooses to dispatch from this.globalEventTarget, if not connected
   *
   * @param {string} name
   * @param {any} detail
   * @param {HTMLElement} node
   * @return {void}
   */
  dispatch (name, detail, node = this.isConnected ? this : this.globalEventTarget) {
    node.dispatchEvent(new CustomEvent(name, {
      detail,
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  }

  /**
   * Each provider has other flags to indicated its connection status, this function should work for all providers
   *
   * @param {ProviderTypes} provider
   * @param {string} url
   * @returns {boolean}
   */
  isProviderConnected = (provider, url) => {
    if (!provider) return false
    // check if instanceof...
    switch (provider.constructor) {
      // @ts-ignore
      case this._sync_importWebsocket?.WebsocketProvider:
        // @ts-ignore
        return provider.synced
      // @ts-ignore
      case this._sync_importWebrtc?.WebrtcProvider:
        // @ts-ignore
        if (url) return provider.signalingConns.find(signalingConn => signalingConn.url === url)?.connected
        // @ts-ignore
        return provider.signalingConns.some(signalingConn => signalingConn.connected)
      // @ts-ignore
      case this._sync_importWebrtcTrystero?.TrysteroProvider:
        // @ts-ignore
        return provider.room.synced
      default:
        // @ts-ignore
        return provider.connected || provider.synced
    }
  }

  /**
   * replaces a url string with a different host
   *
   * @static
   * @param {string} url
   * @return {string}
   */
  static replaceHost (url) {
    let matchedReplaceHost
    // @ts-ignore
    if (self.Environment?.replaceHosts && (matchedReplaceHost = self.Environment.replaceHosts.find(replaceHost => url.match(replaceHost.pattern)))) return url.replace(matchedReplaceHost.pattern, matchedReplaceHost.replacement)
    return url
  }

  /**
   * @name (get) importIndexeddb
   * @returns {Promise<import("./dependencies/y-indexeddb.js")> | import("./dependencies/y-indexeddb.js")}
   */
  get importIndexeddb () {
    return this._importIndexeddb || (this._importIndexeddb = import('./dependencies/y-indexeddb.js')).then(module => (this._sync_ImportIndexeddb = module))
  }

  /**
   * @name (get) importIndexeddb
   * @returns {Promise<import("./dependencies/y-websocket")> | import("./dependencies/y-websocket")}
   */
  get importWebsocket () {
    return this._importWebsocket || (this._importWebsocket = import('./dependencies/y-websocket.js')).then(module => (this._sync_importWebsocket = module))
  }

  /**
   * @name (get) importIndexeddb
   * @returns {Promise<import("./dependencies/y-webrtc.js")> | import("./dependencies/y-webrtc.js")}
   */
  get importWebrtc () {
    return this._importWebrtc || (this._importWebrtc = import('./dependencies/y-webrtc.js')).then(module => (this._sync_importWebrtc = module))
  }

  /**
   * webrtc-trystero https://github.com/WinstonFassett/y-webrtc-trystero
   *
   * @name (get) importIndexeddb
   * @returns {Promise<import("./dependencies/y-webrtc-trystero.js")> | import("./dependencies/y-webrtc-trystero.js")}
   */
  get importWebrtcTrystero () {
    // get a new instance of trystero when this._importWebrtcTrystero got nulled, so that a new session id is disposed. else it does not properly work.
    return this._importWebrtcTrystero || (this._importWebrtcTrystero = import(`./dependencies/y-webrtc-trystero.js?version=${Math.random()}`)).then(module => (this._sync_importWebrtcTrystero = module))
  }

  /**
   * The namespace is prepended to the custom event names
   * priority of value appliance: options, attribute
   *
   * @param {string} value
   */
  set namespace (value) {
    if (value) this.setAttribute('namespace', value)
  }

  /**
   * @return {string}
   */
  get namespace () {
    // @ts-ignore
    return this.getAttribute('namespace')
  }

  /**
   * The room is used as the room name
   * priority of value appliance: url param, options, attribute
   *
   * @param {Promise<string>} value
   */
  set room (value) {
    this._room = value
    value.then(room => {
      if (room) this.setAttribute('room', room)
    })
  }

  /**
   * @return {Promise<string>}
   */
  get room () {
    // @ts-ignore
    return this._room
  }

  /**
   * priority of value appliance: url param, options, attribute
   *
   * @param {string} value
   */
  set websocketUrl (value) {
    this.setAttribute('websocket-url', value)
  }

  /**
   * @return {string}
   */
  get websocketUrl () {
    // @ts-ignore
    return this.getAttribute('websocket-url')
  }

  /**
   * priority of value appliance: url param, options, attribute
   *
   * @param {string} value
   */
  set webrtcUrl (value) {
    this.setAttribute('webrtc-url', value)
  }

  /**
   * @return {string}
   */
  get webrtcUrl () {
    // @ts-ignore
    return this.getAttribute('webrtc-url')
  }

  /**
   * @return {Promise<string>}
   */
  get fingerprint () {
    // FingerprintJS does not work with ES6 Imports and for that we fetch it
    return this._fingerprint || (this._fingerprint = import(`${this.importMetaUrl}dependencies/fp.min.js`).then(
      FingerprintJS => FingerprintJS.load()
    ).then(
      fp => fp.get()
    ).then(
      result => result.visitorId
    ).catch(error => 'no-fingerprint:' + error))
  }

  /**
   * @return {string}
   */
  get epoch () {
    return this._epoch || (this._epoch = EventDrivenYjs.epochDateNow)
  }

  /**
   * @return {string}
   */
  static get epochDateNow () {
    return JSON.stringify({ epoch: Date.now(), uuid: self.crypto.randomUUID() })
  }

  /**
   * @param {'session' | 'local'} name
   * @return {Promise<string>}
   */
  async getEpochStorage (name) {
    const key = `${this.namespace}${await this.room}-${name}-epoch`
    let epoch = self[`${name}Storage`].getItem(key)
    if (epoch) return epoch
    self[`${name}Storage`].setItem(key, String(epoch = this.epoch))
    return epoch
  }

  get globalEventTarget () {
    // @ts-ignore
    return this._globalEventTarget || (this._globalEventTarget = self.Environment?.activeRoute || document.body)
  }
}
