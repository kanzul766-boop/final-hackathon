# Sahulat backend integration testing

This guide prepares an isolated MongoDB Atlas database for the backend integration tests. Do not use the test database for application data, and do not run the seed script as part of this setup.

## 1. Create a dedicated Atlas test database

1. In MongoDB Atlas, create or select a test-only project and cluster. The deployment must be a replica set or sharded cluster; a standalone MongoDB server cannot run the backend's transactions.
2. Create a database user used only by these tests. Grant it read/write access to `sahulat_test`, not to production databases.
3. Restrict Network Access to the IP address from which you will run the tests. Do not use `0.0.0.0/0`.
4. Copy the cluster connection string. Set its database path to exactly `sahulat_test`, for example:

   ```text
   mongodb+srv://<test-user>:<url-encoded-password>@<test-cluster-host>/sahulat_test?retryWrites=true&w=majority
   ```

   URL-encode reserved characters in the database username or password. Do not put an actual URI in source code, a command line, or this guide.

## 2. Set process-only environment variables in PowerShell

Open a **new PowerShell terminal** in `C:\batch 18\backend\E-commerce-Batch-18\backend`. The following helper prompts without echoing the entered URI. Process-scoped variables disappear when that terminal closes.

```powershell
function Set-ProcessSecret([string]$Name) {
    $secure = Read-Host "Enter $Name" -AsSecureString
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try {
        $plainText = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
        [Environment]::SetEnvironmentVariable($Name, $plainText, "Process")
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    }
}

Set-ProcessSecret "TEST_MONGODB_URI"
Set-ProcessSecret "MONGODB_URI"
```

- Enter the **test cluster URI** for `TEST_MONGODB_URI`; its database path must be exactly `sahulat_test`.
- Enter the application's production `MONGODB_URI` for comparison only. The integration tests and topology check connect using `TEST_MONGODB_URI`, not `MONGODB_URI`. Do not run `npm start`, `node server.js`, or `npm run seed` in this terminal.
- Environment variables are available to child processes. Use a dedicated terminal, never print them, and close the terminal after testing.

The integration tests also need a JWT signing secret and admin invite code. Use test-only values; do not use production secrets:

```powershell
$env:JWT_SECRET = "local-integration-only-secret-not-for-production-2026"
$env:ADMIN_INVITE_CODE = "local-integration-only-admin-invite-2026"
$env:CLOUDINARY_CLOUD_NAME = ""
$env:CLOUDINARY_API_KEY = ""
$env:CLOUDINARY_API_SECRET = ""
```

Leaving the Cloudinary variables empty prevents the integration suite from uploading to Cloudinary. In that mode, provider verification is exercised, but real document upload is not.

You can check that the required variables are present without displaying their values:

```powershell
foreach ($name in @("TEST_MONGODB_URI", "MONGODB_URI", "JWT_SECRET", "ADMIN_INVITE_CODE")) {
    if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($name, "Process"))) {
        throw "$name is not configured in this process."
    }
    Write-Output "$name is present"
}
```

## 3. Check transaction support safely

Run the topology check only after setting the process variables:

```powershell
npm.cmd run test:db-check
```

The script first applies the same test-database guard as the integration suite, then connects only to `TEST_MONGODB_URI` and issues the read-only MongoDB `hello` command. It prints only whether the test deployment is a replica set or sharded cluster; it does not print either URI. The test database name must be exactly `sahulat_test`, must differ from the database named by `MONGODB_URI`, and the two URI strings must not be identical.

## 4. Run only the integration tests

From the backend directory, run:

```powershell
npm.cmd run test:integration
```

This targets only `platform.integration.test.js` and `booking-decline.integration.test.js`. They create uniquely named synthetic records and remove only those records by ID. They do not run the seed script or drop collections. A passing run exercises transaction-backed flows against the test deployment; it does not validate Cloudinary uploads while the Cloudinary variables are empty.

If a test fails, preserve its error output but do not switch either variable to a production database. Afterward, close this PowerShell terminal to discard the process-scoped connection strings.
