import { useState } from "react";
import Button from "../../components/Button/Button";
import Toast from "../../components/Toast/Toast";
import "./Contact.css";
function Contact() {
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const [toast, setToast] = useState("");
  const submit = (event) => {
    event.preventDefault();
    if (!form.name || !form.email || !form.message) {
      setToast("Please complete every field.");
      return;
    }
    localStorage.setItem(
      "logix-contact-message",
      JSON.stringify({ ...form, sentAt: new Date().toISOString() }),
    );
    setForm({ name: "", email: "", message: "" });
    setToast("Thanks — your message has been saved.");
  };
  return (
    <main className="contact-page">
      <div>
        <p className="eyebrow">Get in touch</p>
        <h1>We’d love to hear from you.</h1>
        <p>
          Have feedback about a question or an idea for LOGIX? Send us a note.
        </p>
      </div>
      <form onSubmit={submit}>
        <label>
          Name
          <input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
          />
        </label>
        <label>
          Email
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            required
          />
        </label>
        <label>
          Message
          <textarea
            rows="3"
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
            required
          />
        </label>
        <Button type="submit">Send message</Button>
      </form>
      <Toast message={toast} />
    </main>
  );
}
export default Contact;
