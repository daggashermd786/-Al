
rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {

    function isAdmin() {
      return request.auth != null
        && request.auth.token.email == "YOUR_ADMIN_GMAIL@gmail.com";
    }

    match /inbox/{messageId} {

      // Visitors can submit messages, but cannot read them.
      allow create: if
        request.resource.data.keys().hasAll([
          "type", "name", "phone", "message",
          "createdAt", "expiresAt"
        ])
        && request.resource.data.type in [
          "Contact / Comment", "Admission"
        ]
        && request.resource.data.name is string
        && request.resource.data.phone is string
        && request.resource.data.message is string
        && request.resource.data.name.size() <= 70
        && request.resource.data.phone.size() <= 20
        && request.resource.data.message.size() <= 1500
        && request.resource.data.createdAt == request.time
        && request.resource.data.expiresAt > request.time
        && request.resource.data.expiresAt
           <= request.time + duration.value(36, "h");

      // Only academy admin can view or delete messages.
      allow read, delete: if isAdmin();

      // Nobody can modify an existing message.
      allow update: if false;
    }
  }
}
