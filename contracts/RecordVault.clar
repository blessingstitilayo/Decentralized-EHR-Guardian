(define-constant ERR_NOT_AUTHORIZED u100)
(define-constant ERR_INVALID_RECORD u101)
(define-constant ERR_RECORD_NOT_FOUND u102)
(define-constant ERR_INVALID_HASH u103)
(define-constant ERR_INVALID_TYPE u104)
(define-constant ERR_INVALID_METADATA u105)
(define-constant ERR_INVALID_TIMESTAMP u106)
(define-constant ERR_RECORD_EXISTS u107)
(define-constant ERR_INVALID_VERSION u108)
(define-constant ERR_NOT_OWNER u109)

(define-data-var record-counter uint u0)

(define-map records
  { record-id: uint }
  {
    owner: principal,
    data-hash: (buff 32),
    record-type: (string-ascii 30),
    metadata: (string-utf8 200),
    timestamp: uint,
    version: uint,
    active: bool
  }
)

(define-map record-by-hash
  { data-hash: (buff 32) }
  uint
)

(define-map owner-records
  { owner: principal, record-id: uint }
  bool
)

(define-read-only (get-record (record-id uint))
  (map-get? records { record-id: record-id })
)

(define-read-only (get-record-by-hash (data-hash (buff 32)))
  (match (map-get? record-by-hash { data-hash: data-hash })
    record-id (map-get? records { record-id: record-id })
    none
  )
)

(define-read-only (is-record-active (record-id uint))
  (match (map-get? records { record-id: record-id })
    record (and (get active record) (is-eq (get owner record) tx-sender))
    false
  )
)

(define-read-only (get-owner-records (owner principal) (record-id uint))
  (map-get? owner-records { owner: owner, record-id: record-id })
)

(define-private (validate-hash (hash (buff 32)))
  (if (> (len hash) u0)
    (ok true)
    (err ERR_INVALID_HASH)
  )
)

(define-private (validate-type (record-type (string-ascii 30)))
  (if (and (> (len record-type) u0) (<= (len record-type) u30))
    (ok true)
    (err ERR_INVALID_TYPE)
  )
)

(define-private (validate-metadata (metadata (string-utf8 200)))
  (if (<= (len metadata) u200)
    (ok true)
    (err ERR_INVALID_METADATA)
  )
)

(define-public (add-record (data-hash (buff 32)) (record-type (string-ascii 30)) (metadata (string-utf8 200)))
  (let
    (
      (record-id (+ (var-get record-counter) u1))
      (existing (map-get? record-by-hash { data-hash: data-hash }))
    )
    (try! (validate-hash data-hash))
    (try! (validate-type record-type))
    (try! (validate-metadata metadata))
    (asserts! (is-none existing) (err ERR_RECORD_EXISTS))
    (map-set records
      { record-id: record-id }
      {
        owner: tx-sender,
        data-hash: data-hash,
        record-type: record-type,
        metadata: metadata,
        timestamp: block-height,
        version: u1,
        active: true
      }
    )
    (map-set record-by-hash { data-hash: data-hash } record-id)
    (map-set owner-records { owner: tx-sender, record-id: record-id } true)
    (var-set record-counter record-id)
    (print { event: "record-added", record-id: record-id, owner: tx-sender })
    (ok record-id)
  )
)

(define-public (update-record (record-id uint) (data-hash (buff 32)) (metadata (string-utf8 200)))
  (let
    (
      (record (unwrap! (map-get? records { record-id: record-id }) (err ERR_RECORD_NOT_FOUND)))
      (current-hash (get data-hash record))
    )
    (asserts! (is-eq (get owner record) tx-sender) (err ERR_NOT_OWNER))
    (asserts! (get active record) (err ERR_INVALID_RECORD))
    (try! (validate-hash data-hash))
    (try! (validate-metadata metadata))
    (map-delete record-by-hash { data-hash: current-hash })
    (map-set records
      { record-id: record-id }
      (merge record
        {
          data-hash: data-hash,
          metadata: metadata,
          timestamp: block-height,
          version: (+ (get version record) u1)
        }
      )
    )
    (map-set record-by-hash { data-hash: data-hash } record-id)
    (print { event: "record-updated", record-id: record-id })
    (ok true)
  )
)

(define-public (deactivate-record (record-id uint))
  (let
    (
      (record (unwrap! (map-get? records { record-id: record-id }) (err ERR_RECORD_NOT_FOUND)))
    )
    (asserts! (is-eq (get owner record) tx-sender) (err ERR_NOT_OWNER))
    (asserts! (get active record) (err ERR_INVALID_RECORD))
    (map-set records
      { record-id: record-id }
      (merge record { active: false })
    )
    (map-delete owner-records { owner: tx-sender, record-id: record-id })
    (print { event: "record-deactivated", record-id: record-id })
    (ok true)
  )
)