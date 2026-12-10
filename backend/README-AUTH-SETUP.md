# DevPulse PostgreSQL + Email OTP setup

## Included
- PostgreSQL/JPA persistence for users and email OTP challenges.
- Request OTP, verify OTP, complete registration endpoints.
- BCrypt password hashing; raw passwords and OTPs are never stored.
- OTP expires after 5 minutes, max 5 verification attempts, 60-second resend cooldown.
- OTP verification returns a short-lived registration token; completing registration consumes it.

## 1. Create database
In pgAdmin or psql, create a database named `devpulse_db`.
Do not create tables manually; Hibernate creates the initial tables from the entities.

## 2. Set environment variables in the SAME PowerShell terminal
```powershell
$env:DB_URL = "jdbc:postgresql://localhost:5432/devpulse_db"
$env:DB_USERNAME = "postgres"
$env:DB_PASSWORD = "YOUR_POSTGRES_PASSWORD"
$env:GITHUB_TOKEN = "YOUR_EXISTING_GITHUB_TOKEN"

$env:MAIL_HOST = "smtp.gmail.com"
$env:MAIL_PORT = "587"
$env:MAIL_USERNAME = "your-sender@gmail.com"
$env:MAIL_PASSWORD = "YOUR_16_CHARACTER_GOOGLE_APP_PASSWORD"
```
For Gmail, enable 2-Step Verification and create an App Password. Do not use your normal Gmail password. Never paste credentials into chat or commit them to Git.

If email settings are not configured, OTP email delivery will fail and registration will not be completed. This is intentional; the API does not expose a demo OTP.

## 3. Start backend
```powershell
cd "C:\Users\kavin\OneDrive\Desktop\github activity\backend"
.\mvnw.cmd spring-boot:run
```
The first run downloads the new Maven dependencies. Ensure PostgreSQL service is running.

## 4. API flow
Base URL: `http://localhost:8080/api/auth`

### Request OTP
POST `/register/request-otp`
```json
{"email":"you@example.com"}
```

### Verify OTP
POST `/register/verify-otp`
```json
{"email":"you@example.com","otp":"123456"}
```
Response includes `verificationToken`. Keep it in frontend memory only until registration is completed.

### Complete registration
POST `/register/complete`
```json
{
  "email":"you@example.com",
  "verificationToken":"TOKEN_FROM_VERIFY_RESPONSE",
  "password":"Choose-a-strong-password"
}
```

The account is created only after successful OTP verification and password creation.

## Security notes
- OTP hash and verification-token hash are stored, never their raw values.
- Passwords are stored as BCrypt hashes.
- OTP is valid for 5 minutes; at most 5 incorrect attempts; resend cooldown is 60 seconds.
- The verification token expires after 10 minutes and is consumed once.
- This is the registration foundation, not the complete login/session/JWT system yet.
- `ddl-auto=update` is for local development only. Add schema migrations and change to `validate` before production.
