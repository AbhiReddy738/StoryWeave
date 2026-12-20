import { useState, useEffect } from 'react'
import './LoginPage.css'
import { Link, useNavigate } from 'react-router-dom'
import axios from 'axios'
import { useAuth } from '../../context/AuthContext.jsx'
import { API_BASE_URL } from '../../config'

const DEMO_EMAIL = 'abhinayreddy738757@gmail.com'
const DEMO_PASSWORD = '123'

const LoginPage = () => {
  const navigate = useNavigate()
  const { login, user } = useAuth()

  // Redirect if already logged in
  useEffect(() => {
    if (user) {
      navigate('/', { replace: true })
    }
  }, [user, navigate])

  // Pre-filled with demo viewer credentials (fully editable for real accounts)
  const [email, setEmail] = useState(DEMO_EMAIL)
  const [password, setPassword] = useState(DEMO_PASSWORD)

  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const performLogin = async (loginEmail, loginPassword) => {
    if (!loginEmail || !loginPassword) {
      setError('Please enter all details')
      return
    }

    try {
      setLoading(true)
      setError('')

      const res = await axios.post(`${API_BASE_URL}/auth/login`, {
        email: loginEmail,
        password: loginPassword
      })

      login(res.data.token, res.data.user)

      setEmail('')
      setPassword('')

      navigate('/', { replace: true })
    } catch (err) {
      if (err.response?.data?.message) {
        setError(err.response.data.message)
      } else {
        setError('Invalid Email or Password')
      }
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    await performLogin(email, password)
  }

  const handleDemoLogin = async () => {
    setEmail(DEMO_EMAIL)
    setPassword(DEMO_PASSWORD)
    await performLogin(DEMO_EMAIL, DEMO_PASSWORD)
  }

  return (
    <div className='container'>
      <div className='login-box'>
        <h2 className='title'>Welcome Back</h2>
        <p className='subtitle'>Login to StoryWeave</p>

        {/* Demo / Viewer Account Banner */}
        <div className='demo-account-banner' role='note' aria-label='Demo viewer account credentials'>
          <div className='demo-account-header'>
            <span className='demo-account-badge'>Demo / Viewer Account</span>
            <span className='demo-account-hint'>No registration needed</span>
          </div>
          <div className='demo-account-creds'>
            <div>
              <strong>Email:</strong> <code>{DEMO_EMAIL}</code>
            </div>
            <div>
              <strong>Password:</strong> <code>{DEMO_PASSWORD}</code>
            </div>
          </div>
          <button
            type='button'
            className='demo-account-btn'
            onClick={handleDemoLogin}
            disabled={loading}
          >
            {loading ? 'Signing in...' : 'Sign in as Demo Viewer'}
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className='email'>
            <label htmlFor='login-email'>Email</label>
            <input
              id='login-email'
              type='email'
              placeholder='Enter your email'
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className='pass'>
            <label htmlFor='login-password'>Password</label>

            <div className='password-input'>
              <input
                id='login-password'
                type={showPassword ? 'text' : 'password'}
                placeholder='Enter your password'
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />

              <span
                className='eye-icon'
                onClick={() => setShowPassword(!showPassword)}
                role='button'
                tabIndex={0}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setShowPassword(!showPassword)
                  }
                }}
              >
                {showPassword ? '🙈' : '👁'}
              </span>
            </div>

            {error && <p className='error-message'>{error}</p>}
          </div>

          <div className='signin'>
            <button type='submit' disabled={loading}>
              {loading ? 'Logging in...' : 'Login'}
            </button>
          </div>
        </form>

        <p className='register-link'>
          Don't have an account? <Link to='/register'>Register</Link>
        </p>
      </div>
    </div>
  )
}

export default LoginPage
