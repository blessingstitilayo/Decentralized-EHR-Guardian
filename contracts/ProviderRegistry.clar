(define-constant ERR_NOT_AUTHORIZED u300)
(define-constant ERR_PROVIDER_EXISTS u301)
(define-constant ERR_PROVIDER_NOT_FOUND u302)
(define-constant ERR_INVALID_LICENSE u303)
(define-constant ERR_LICENSE_EXPIRED u304)
(define-constant ERR_INVALID_SPECIALTY u305)
(define-constant ERR_INVALID_COUNTRY u306)
(define-constant ERR_INVALID_STATUS u307)

(define-data-var provider-counter uint u0)
(define-data-var registry-authority principal (as-contract tx-sender))

(define-map providers
  { provider-id: uint }
  {
    wallet: principal,
    name: (string-ascii 100),
    license-hash: (buff 32),
    specialty: (string-ascii 50),
    country: (string-ascii 3),
    verified-at: uint,
    expires-at: uint,
    active: bool,
    reputation: uint
  }
)

(define-map provider-by-wallet
  principal
  uint
)

(define-map provider-by-license
  (buff 32)
  uint
)

(define-read-only (get-provider (provider-id uint))
  (map-get? providers { provider-id: provider-id })
)

(define-read-only (get-provider-by-wallet (wallet principal))
  (match (map-get? provider-by-wallet wallet)
    id (map-get? providers { provider-id: id })
    none
  )
)

(define-read-only (get-provider-by-license (license-hash (buff 32)))
  (match (map-get? provider-by-license license-hash)
    id (map-get? providers { provider-id: id })
    none
  )
)

(define-read-only (is-provider-active (provider-id uint))
  (match (map-get? providers { provider-id: provider-id })
    provider (and (get active provider) (< block-height (get expires-at provider)))
    false
  )
)

(define-private (validate-license-hash (hash (buff 32)))
  (if (not (is-eq (len hash) u32))
    (err ERR_INVALID_LICENSE)
    (ok true)
  )
)

(define-private (validate-specialty (spec (string-ascii 50)))
  (if (and (> (len spec) u0) (<= (len spec) u50))
    (ok true)
    (err ERR_INVALID_SPECIALTY)
  )
)

(define-private (validate-country (code (string-ascii 3)))
  (if (and (is-eq (len code) u3) (is-alpha code))
    (ok true)
    (err ERR_INVALID_COUNTRY)
  )
)

(define-private (validate-expiry (expiry uint))
  (if (> expiry block-height)
    (ok true)
    (err ERR_LICENSE_EXPIRED)
  )
)

(define-public (register-provider
  (name (string-ascii 100))
  (license-hash (buff 32))
  (specialty (string-ascii 50))
  (country (string-ascii 3))
  (validity-period uint)
)
  (let (
    (provider-id (+ (var-get provider-counter) u1))
    (wallet tx-sender)
    (expires-at (+ block-height validity-period))
  )
    (asserts! (is-eq tx-sender (var-get registry-authority)) (err ERR_NOT_AUTHORIZED))
    (try! (validate-license-hash license-hash))
    (try! (validate-specialty specialty))
    (try! (validate-country country))
    (try! (validate-expiry expires-at))
    (asserts! (is-none (map-get? provider-by-wallet wallet)) (err ERR_PROVIDER_EXISTS))
    (asserts! (is-none (map-get? provider-by-license license-hash)) (err ERR_PROVIDER_EXISTS))
    (map-set providers
      { provider-id: provider-id }
      {
        wallet: wallet,
        name: name,
        license-hash: license-hash,
        specialty: specialty,
  country: country,
  verified-at: block-height,
        expires-at: expires-at,
        active: true,
        reputation: u0
      }
    )
    (map-set provider-by-wallet wallet provider-id)
    (map-set provider-by-license license-hash provider-id)
    (var-set provider-counter provider-id)
    (print { event: "provider-registered", provider-id: provider-id, wallet: wallet })
    (ok provider-id)
  )
)

(define-public (update-provider-status (provider-id uint) (active bool))
  (let ((provider (unwrap! (map-get? providers { provider-id: provider-id }) (err ERR_PROVIDER_NOT_FOUND))))
    (asserts! (is-eq tx-sender (var-get registry-authority)) (err ERR_NOT_AUTHORIZED))
    (map-set providers
      { provider-id: provider-id }
      (merge provider { active: active })
    )
    (print { event: "provider-status-updated", provider-id: provider-id, active: active })
    (ok true)
  )
)

(define-public (renew-provider-license (provider-id uint) (new-validity-period uint))
  (let (
    (provider (unwrap! (map-get? providers { provider-id: provider-id }) (err ERR_PROVIDER_NOT_FOUND)))
    (new-expiry (+ block-height new-validity-period))
  )
    (asserts! (is-eq tx-sender (get wallet provider)) (err ERR_NOT_AUTHORIZED))
    (try! (validate-expiry new-expiry))
    (map-set providers
      { provider-id: provider-id }
      (merge provider { expires-at: new-expiry })
    )
    (print { event: "provider-license-renewed", provider-id: provider-id })
    (ok true)
  )
)

(define-public (increment-reputation (provider-id uint))
  (let ((provider (unwrap! (map-get? providers { provider-id: provider-id }) (err ERR_PROVIDER_NOT_FOUND))))
    (asserts! (not (is-eq tx-sender (get wallet provider))) (err ERR_NOT_AUTHORIZED))
    (map-set providers
      { provider-id: provider-id }
      (merge provider { reputation: (+ (get reputation provider) u1) })
    )
    (ok true)
  )
)