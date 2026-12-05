import { forwardRef } from 'react'
import { Cormorant_Garamond, DM_Sans } from 'next/font/google'
import styles from './wedding-hero.module.css'

const serif = Cormorant_Garamond({ subsets: ['latin'], weight: ['400', '600'], display: 'swap' })
const sans = DM_Sans({ subsets: ['latin'], weight: ['400', '500', '600'], display: 'swap' })

/*
 * The wedding site's home page as a guest first sees it: its header and the
 * two frosted cards over the view, as on the real site (same type, colours and
 * sizes, with a container query standing in for its breakpoints). It is laid
 * out at the size of a screen and scaled down into the card by whoever holds
 * it. Purely a picture: nothing in it can be clicked.
 */
const WeddingHero = forwardRef(function WeddingHero({ className = '', style }, ref) {
  return (
    <div ref={ref} className={`${styles.hero} ${sans.className} ${className}`} style={{ '--serif': serif.style.fontFamily, ...style }} aria-hidden="true">
      <div className={styles.header}>
        <div className={styles.container}>
          <span className={styles.logo}>R &amp; R</span>
          <span className={styles.nav}>
            <span>Home</span>
            <span>Schedule</span>
            <span>Travel</span>
            <span>Stay</span>
          </span>
          <span className={styles.menu} />
        </div>
      </div>
      <div className={`${styles.container} ${styles.body}`}>
        <div className={styles.invite}>
          <p className={styles.kicker}>Together with their families</p>
          <p className={styles.names}>Rachael &amp; Robbie</p>
          <p className={styles.request}>Request the pleasure of your company</p>
          <p className={styles.at}>at their wedding celebration</p>
          <div className={styles.login}>
            <p className={styles.prompt}>Enter your RSVP code to get started</p>
            <p className={styles.label}>RSVP Code</p>
            <div className={styles.input}>e.g. MURPHY-7284</div>
            <div className={styles.button}>Enter</div>
            <p className={styles.hint}>Your code is printed on your invitation</p>
          </div>
        </div>
        <div className={styles.date}>
          <p className={styles.day}>5th September 2026</p>
          <p className={styles.place}>Chateau de Paraza, France</p>
          <div className={styles.countdown}>
            {['Days', 'Hours', 'Minutes', 'Seconds'].map((l) => (
              <div key={l}>
                <div className={styles.box}><span className={styles.num}>00</span></div>
                <span className={styles.unit}>{l}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
})

export default WeddingHero
