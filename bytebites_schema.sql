CREATE TABLE StaffUser(
staff_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name varchar(50) NOT NULL,
  email varchar(200) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role varchar(100) NOT NULL
);

CREATE TABLE Client(
client_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
name varchar(50) NOT NULL,
email varchar(200) NOT NULL UNIQUE,
phone varchar(20)
);

CREATE TABLE Artist (
artist_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  staff_id int NOT NULL UNIQUE REFERENCES StaffUser(staff_id),
  name varchar(50) NOT NULL,
  specialty TEXT,
  bio TEXT,
  profile_image varchar(300)
);


CREATE TABLE IntakeRecord (
intake_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
client_id int NOT NULL REFERENCES Client(client_id),
answers TEXT,
status varchar(100) NOT NULL,
submitted_at TIMESTAMP
);

CREATE TABLE ConsentRecord(
consent_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  intake_id int NOT NULL REFERENCES IntakeRecord(intake_id),
  consent_given BOOLEAN NOT NULL,
  signed_at TIMESTAMP
);

CREATE TABLE Portfolio (
portfolio_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  artist_id int NOT NULL REFERENCES Artist(artist_id),
  image_url varchar(300) NOT NULL,
  description TEXT,
  uploaded_at TIMESTAMP
);

CREATE TABLE StudioInfo(
 studio_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  studio_name varchar(100) NOT NULL,
  address varchar(100) NOT NULL,
   phone varchar(50),
   email varchar(200) NOT NULL,
   description TEXT NOT NULL
);

CREATE TABLE ArtistIntakeAssignment (
  artist_id INT NOT NULL REFERENCES Artist(artist_id),
  intake_id INT NOT NULL REFERENCES IntakeRecord(intake_id),
  PRIMARY KEY (artist_id, intake_id)
);

