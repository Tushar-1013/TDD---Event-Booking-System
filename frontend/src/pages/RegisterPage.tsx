import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { AuthLayout } from '../components/AuthLayout';
import { Button } from '../components/Button';
import { FormAlert } from '../components/FormAlert';
import { TextField } from '../components/TextField';
import { Ticket } from '../components/Ticket';
import { FormErrors, NO_ERRORS, toFormErrors, withoutFieldError } from '../forms';

export default function RegisterPage() {
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<FormErrors>(NO_ERRORS);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setErrors(NO_ERRORS);
    try {
      // On success the auth state changes and GuestRoute redirects, so nothing else to do here.
      await register(name, email, password);
    } catch (error) {
      setErrors(toFormErrors(error));
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <Ticket
        stub={
          <>
            <h1 className="font-display text-3xl font-extrabold tracking-tight">Create your account</h1>
            <p className="mt-1 text-ink-muted">It takes a minute, and you can book straight away.</p>
          </>
        }
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <FormAlert message={errors.form} />
          <TextField
            label="Name"
            autoComplete="name"
            value={name}
            error={errors.fields.name}
            onChange={(e) => {
              setName(e.target.value);
              setErrors((current) => withoutFieldError(current, 'name'));
            }}
          />
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            error={errors.fields.email}
            onChange={(e) => {
              setEmail(e.target.value);
              setErrors((current) => withoutFieldError(current, 'email'));
            }}
          />
          <TextField
            label="Password"
            type="password"
            autoComplete="new-password"
            hint="Use at least 8 characters."
            value={password}
            error={errors.fields.password}
            onChange={(e) => {
              setPassword(e.target.value);
              setErrors((current) => withoutFieldError(current, 'password'));
            }}
          />
          <Button type="submit" disabled={submitting} className="w-full">
            {submitting ? 'Creating account…' : 'Create account'}
          </Button>
        </form>
        <p className="mt-5 text-sm text-ink-muted">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand underline underline-offset-2">
            Sign in
          </Link>
        </p>
      </Ticket>
    </AuthLayout>
  );
}
