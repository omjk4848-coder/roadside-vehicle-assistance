# API Reference

Base URL: `http://localhost:3000/api`

For protected routes, send `Authorization: Bearer <token>`.

## Register
`POST /auth/register`
```json
{"name":"Demo Customer","email":"customer@example.com","phone":"9876543210","password":"demoPass123"}
```

## Login
`POST /auth/login`
```json
{"email":"customer@example.com","password":"demoPass123"}
```

## Create a booking
`POST /bookings`
```json
{
  "service":"Flat tyre / puncture",
  "vehicleType":"Two-wheeler",
  "vehicleModel":"Bajaj Platina",
  "location":"Kothrud, Pune",
  "preferredTime":"2026-12-20T11:30",
  "description":"Rear tyre puncture",
  "mechanicId":1
}
```

## Booking statuses
`Pending` → `Accepted` → `On the way` → `Completed`

A customer may cancel a booking that is not already completed or cancelled.
