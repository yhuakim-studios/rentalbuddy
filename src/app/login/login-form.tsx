'use client';

import { useActionState, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { signIn, signUp } from '@/app/actions/auth';
import { INITIAL_AUTH_STATE } from '@/lib/form-state';

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="btn-primary w-full" type="submit" disabled={pending}>
      {pending ? 'Please wait…' : label}
    </button>
  );
}

export function LoginForm({ next }: { next: string }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [state, action] = useActionState(mode === 'signin' ? signIn : signUp, INITIAL_AUTH_STATE);

  return (
    <div>
      <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-[var(--color-canvas)] p-1 text-sm font-medium">
        {(['signin', 'signup'] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setMode(value)}
            className={`rounded-md py-2 ${mode === value ? 'bg-white shadow-sm' : 'text-[var(--color-muted)]'}`}
          >
            {value === 'signin' ? 'Sign in' : 'Create account'}
          </button>
        ))}
      </div>

      <form action={action} className="space-y-4">
        <input type="hidden" name="next" value={next} />

        {state.error && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
            {state.error}
          </p>
        )}
        {state.notice && (
          <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{state.notice}</p>
        )}

        {mode === 'signup' && (
          <div>
            <label className="label" htmlFor="fullName">
              Full name
            </label>
            <input id="fullName" name="fullName" className="field" autoComplete="name" />
          </div>
        )}

        <div>
          <label className="label" htmlFor="email">
            Email
          </label>
          <input id="email" name="email" type="email" className="field" required autoComplete="email" />
        </div>

        <div>
          <label className="label" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            className="field"
            required
            minLength={8}
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
          />
        </div>

        <Submit label={mode === 'signin' ? 'Sign in' : 'Create account'} />
      </form>
    </div>
  );
}
