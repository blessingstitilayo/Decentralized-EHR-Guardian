(define-constant ERR_NOT_AUTHORIZED u100)
(define-constant ERR_INVALID_PATIENT u101)
(define-constant ERR_INVALID_PROVIDER u102)
(define-constant ERR_INVALID_SCOPE u103)
(define-constant ERR_INVALID_EXPIRY u104)
(define-constant ERR_CONSENT_NOT_FOUND u105)
(define-constant ERR_CONSENT_EXPIRED u106)
(define-constant ERR_INVALID_TOKEN u107)
(define-constant ERR_INVALID_DURATION u108)
(define-constant ERR_ALREADY_ACTIVE u109)
(define-constant ERR_INVALID_AUTHORITY u110)

(define-data-var consent-counter uint u0)
(define-data-var authority-contract (optional principal) none)

(define-map consents
  { consent-id: uint }
  {
    patient: principal,
    provider: principal,
    scope: (string-ascii 50),
    expiry: uint,
    active: bool,
    token: (buff 32),
    created-at: uint
  }
)

(define-map consent-by-token
  { token: (buff 32) }
  uint
)

(define-map patient-consents
  { patient: principal, consent-id: uint }
  bool
)

(define-read-only (get-consent (consent-id uint))
  (map-get? consents { consent-id: consent-id })
)

(define-read-only (get-consent-by-token (token (buff 32)))
  (match (map-get? consent-by-token { token: token })
    consent-id (map-get? consents { consent-id: consent-id })
    none
  )
)

(define-read-only (is-consent-active (consent-id uint))
  (match (map-get? consents { consent-id: consent-id })
    consent (and (get active consent) (< block-height (get expiry consent)))
    false
  )
)

(define-read-only (get-patient-consents (patient principal) (consent-id uint))
  (map-get? patient-consents { patient: patient, consent-id: consent-id })
)

(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
    (ok true)
    (err ERR_NOT_AUTHORIZED)
  )
)

(define-private (validate-scope (scope (string-ascii 50)))
  (if (and (> (len scope) u0) (<= (len scope) u50))
    (ok true)
    (err ERR_INVALID_SCOPE)
  )
)

(define-private (validate-expiry (expiry uint))
  (if (> expiry block-height)
    (ok true)
    (err ERR_INVALID_EXPIRY)
  )
)

(define-private (validate-duration (duration uint))
  (if (> duration u0)
    (ok true)
    (err ERR_INVALID_DURATION)
  )
)

(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR_INVALID_AUTHORITY))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)

(define-public (create-consent (provider principal) (scope (string-ascii 50)) (duration uint))
  (let
    (
      (consent-id (+ (var-get consent-counter) u1))
      (expiry (+ block-height duration))
      (token (hash160 (concat (unwrap-panic (principal-to-buff tx-sender)) (unwrap-panic (principal-to-buff provider)))))
    )
    (try! (validate-principal provider))
    (try! (validate-scope scope))
    (try! (validate-duration duration))
    (try! (validate-expiry expiry))
    (asserts! (is-some (var-get authority-contract)) (err ERR_INVALID_AUTHORITY))
    (map-set consents
      { consent-id: consent-id }
      {
        patient: tx-sender,
        provider: provider,
        scope: scope,
        expiry: expiry,
        active: true,
        token: token,
        created-at: block-height
      }
    )
    (map-set consent-by-token { token: token } consent-id)
    (map-set patient-consents { patient: tx-sender, consent-id: consent-id } true)
    (var-set consent-counter consent-id)
    (print { event: "consent-created", consent-id: consent-id, patient: tx-sender, provider: provider })
    (ok consent-id)
  )
)

(define-public (revoke-consent (consent-id uint))
  (let
    (
      (consent (unwrap! (map-get? consents { consent-id: consent-id }) (err ERR_CONSENT_NOT_FOUND)))
    )
    (asserts! (is-eq (get patient consent) tx-sender) (err ERR_NOT_AUTHORIZED))
    (asserts! (get active consent) (err ERR_CONSENT_EXPIRED))
    (map-set consents
      { consent-id: consent-id }
      (merge consent { active: false })
    )
    (map-delete patient-consents { patient: tx-sender, consent-id: consent-id })
    (map-delete consent-by-token { token: (get token consent) })
    (print { event: "consent-revoked", consent-id: consent-id })
    (ok true)
  )
)

(define-public (verify-consent (token (buff 32)))
  (let
    (
      (consent-id (unwrap! (map-get? consent-by-token { token: token }) (err ERR_INVALID_TOKEN)))
      (consent (unwrap! (map-get? consents { consent-id: consent-id }) (err ERR_CONSENT_NOT_FOUND)))
    )
    (asserts! (get active consent) (err ERR_CONSENT_EXPIRED))
    (asserts! (< block-height (get expiry consent)) (err ERR_CONSENT_EXPIRED))
    (asserts! (is-eq (get provider consent) tx-sender) (err ERR_NOT_AUTHORIZED))
    (print { event: "consent-verified", consent-id: consent-id, provider: tx-sender })
    (ok consent-id)
  )
)