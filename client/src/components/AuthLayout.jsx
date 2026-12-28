import VenueDemo from "./VenueDemo";
import "./AuthLayout.css";

/** Sign-in, sign-up and the organizer application share this layout. */
function AuthLayout({ title, intro, children }) {
  return (
    <main className="auth">
      <div className="auth-form">
        <h1>{title}</h1>
        {intro && <p>{intro}</p>}
        {children}
      </div>
      <aside className="auth-side"><VenueDemo /></aside>
    </main>
  );
}

export default AuthLayout;
