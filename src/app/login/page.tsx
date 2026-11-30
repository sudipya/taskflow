
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignup, setIsSignup] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleAuth() {
    setLoading(true);
    setMessage("");

    const result = isSignup
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });

    setLoading(false);

    if (result.error) {
      setMessage(result.error.message);
      return;
    }

    if (isSignup && !result.data.session) {
      setMessage("Account created. Check your email to confirm it.");
      return;
    }

    router.push("/");
  }

  return (
    <main style={{
      minHeight: "100vh",
      display: "grid",
      placeItems: "center",
      background: "#100d18",
      color: "white",
      fontFamily: "Arial"
    }}>
      <div style={{
        width: "min(360px, 85vw)",
        padding: "32px",
        borderRadius: "18px",
        background: "#1b1725"
      }}>
        <h1>TaskFlow</h1>
        <h2>{isSignup ? "Create account" : "Welcome back"}</h2>

        <input
          style={fieldStyle}
          type="email"
          placeholder="Email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <input
          style={fieldStyle}
          type="password"
          placeholder="Password (minimum 6 characters)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <button style={buttonStyle} onClick={handleAuth} disabled={loading}>
          {loading ? "Please wait..." : isSignup ? "Sign up" : "Log in"}
        </button>

        <p>{message}</p>

        <button
          style={{ ...buttonStyle, background: "#30263f" }}
          onClick={() => {
            setIsSignup(!isSignup);
            setMessage("");
          }}
        >
          {isSignup ? "Already have an account? Log in" : "Create a new account"}
        </button>
      </div>
    </main>
  );
}

const fieldStyle = {
  display: "block",
  width: "100%",
  padding: "13px",
  margin: "14px 0",
  boxSizing: "border-box" as const,
  borderRadius: "8px",
  border: "1px solid #51445f",
  background: "#100d18",
  color: "white"
};

const buttonStyle = {
  width: "100%",
  padding: "13px",
  marginTop: "12px",
  border: "none",
  borderRadius: "8px",
  background: "#8955f5",
  color: "white",
  cursor: "pointer"
};
