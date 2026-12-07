import { ReservationState } from "@/components/mitra/reservation-views";
import styles from "@/components/mitra/mitra-dashboard.module.css";

export default function ReservationNotFound() {
  return <main className={styles.main}><ReservationState kind="not-found" /></main>;
}
